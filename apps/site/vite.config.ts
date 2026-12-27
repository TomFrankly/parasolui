import { createServer, defineConfig, type Plugin, type ViteDevServer } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { themeBootScript } from '@parasolui/ui/theme-boot'
import { markup } from '@parasolui/markup/vite'
import { guarded } from '@parasolui/ui/dev-guard'
import { dark, light, theme as native } from '@parasolui/tokens/native'
import { themeInfo, type Theme } from '@parasolui/tokens/themes'
import { GROUPS } from './src/page/themes'
import { PAGE_DEMOS } from './src/page/demos'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { benchData, mediaAddress, serveFolder } from '../bench/scripts/bench-data.mjs'
import { published, site } from './site.config.mjs'
import { SITE_THEME, SITE_THEME_DEFAULT } from './src/theme-options'

/**
 * The page's few colors, from the kit's tokens, so the page never writes a color of its own. The page's boot script
 * (`%THEME_BOOT%`, the kit's, with the site's theme options) puts the saved theme's classes on <html> before the first
 * paint, or the site's default's when nothing is saved: the default's colors for `.parasol-<default>`, Dark's for any
 * other dark theme (`.dark`) and Light's for a light one (`.light-mode`) until kit.css brings the theme's own. With
 * scripts off nothing is on <html>, and the page is in the default theme.
 */
const colors = (t: typeof light) =>
	`--lp-bg:${t.backdrop};--lp-app:${t.background};--lp-ink:${t.foregroundStrong};--lp-fg:${t.foreground};--lp-soft:${t.mutedForeground};--lp-line:${t.border};--lp-live:${t.successText};--lp-accent:${t.primaryText}` +
	// The kit's primary Button (its `primary` tone): the page's main actions.
	`;--lp-primary:${t.primarySolid};--lp-primary-ink:${t.primarySolidForeground};--lp-primary-hover:${t.primarySolidHover};--lp-primary-pressed:${t.primarySolidPressed}`
const start = native[SITE_THEME_DEFAULT]
const startScheme = themeInfo[SITE_THEME_DEFAULT].scheme
// Each rule is as specific as kit.css's `:root` and `:root.dark` or less, so the kit's live colors, which load after it, win.
const themes = `:root{${colors(light)}}:root.dark{${colors(dark)}}:root:not(.light-mode,.dark-mode),:root.parasol-${SITE_THEME_DEFAULT}{${colors(start)};color-scheme:${startScheme}}`
/**
 * The hero's still is the first demo in the default theme (scripts/stills.mjs). Once another theme is on the page (the
 * boot script always puts a mode class on), the still is hidden and the frame shows the theme's background until the
 * live app fades in over it. With scripts off it shows.
 */
const stills = `:root:is(.light-mode,.dark-mode):not(.parasol-${SITE_THEME_DEFAULT}) .lp-still{visibility:hidden}`
/**
 * The Themes section's list, in the kit picker's groups (a grouped listbox, main.ts): each theme's
 * name after a swatch of its background and accent colors from its tokens.
 */
const option = (t: Theme, i: number) => {
	const c = native[t]
	return `<li role="option" class="lp-theme-opt parasol-focus-inset" id="theme-${t}" data-theme="${t}" aria-selected="false" tabindex="${i === 0 ? 0 : -1}"><span class="lp-dot" style="--dot-bg:${c.background};--dot-ink:${c.foregroundStrong};--dot-accent:${c.primarySolid}"><i></i><i></i></span><span class="lp-theme-name">${themeInfo[t].label}</span><svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></li>`
}
let n = 0
const themeList = GROUPS.map((g) => `<ul role="group" aria-labelledby="themes-${g.id}"><li role="presentation" class="lp-theme-h" id="themes-${g.id}">${g.label}</li>${g.themes.map((t) => option(t, n++)).join('')}</ul>`).join('')
/**
 * The demos' tabs and cards, from src/page/demos.ts: those ready, whose folder has an App.svelte,
 * the first one chosen. A card is the demo's icon on a tile (`.lp-demo-art`, where a picture of the demo could go),
 * its name and its line.
 */
const demos = PAGE_DEMOS.filter((d) => !d.soon && existsSync(new URL(`./src/demos/${d.id}/App.svelte`, import.meta.url)))
const demoTabs = demos
	.map((d, i) => `<button type="button" class="lp-tab parasol-focus-inset" role="tab" id="tab-${d.id}" data-demo="${d.id}" aria-selected="${i === 0}" aria-controls="hero" aria-label="${d.name}"${i ? ' tabindex="-1"' : ''}><svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true">${d.icon}</svg><span>${d.name}</span></button>`)
	.join('')
const demoCards = demos
	.map((d, i) => `<button type="button" class="lp-demo" data-demo="${d.id}" aria-pressed="${i === 0}"><span class="lp-demo-art" aria-hidden="true"><svg class="lp-i" viewBox="0 0 24 24">${d.icon}</svg></span><span class="lp-demo-name">${d.name}</span></button>`)
	.join('')
/** The kit's version, for the footer. */
const kit = JSON.parse(readFileSync(new URL('../../packages/ui/package.json', import.meta.url), 'utf8')) as { version: string }
const fills: Record<string, string> = { ...site, THEME_COLORS: themes + stills, THEME_BOOT: themeBootScript(SITE_THEME), BG_START: start.background, THEME_LIST: themeList, DEMO_TABS: demoTabs, DEMO_CARDS: demoCards, FIRST_DEMO: demos[0].id, VERSION: kit.version }
/** `<!-- if:published -->…<!-- end:published -->` (and `unpublished`) in the HTML: kept or left out by site.config.mjs's `published`. */
const gate = (html: string) =>
	html.replace(/[ \t]*<!-- if:(published|unpublished)\b[^>]*-->\n?([\s\S]*?)[ \t]*<!-- end:\1 -->\n?/g, (_, when: string, body: string) => ((when === 'published') === published ? body : ''))

/**
 * The dev server has no `/demo/` (a build puts the bench there), so its Demo links go to the bench's own dev
 * server: `npm run dev -w bench`, on SITE_DEV_DEMO_URL's port. SITE_DEMO_URL still wins.
 */
const DEV_DEMO_URL = process.env.SITE_DEMO_URL ?? process.env.SITE_DEV_DEMO_URL ?? 'http://localhost:5871/'

/**
 * The site's other two apps on the dev server, at the paths a build will put them: the docs
 * (`npm run dev -w docs`, apps/docs) at /docs/ and the catalog (`vite apps/catalog --base /catalog/`)
 * at /catalog/, each proxied from its own dev server. The catalog's data API sits at /__catalog/.
 */
const DEV_DOCS = process.env.SITE_DEV_DOCS ?? 'http://localhost:5357'
const DEV_CATALOG = process.env.SITE_DEV_CATALOG ?? 'http://localhost:5359'
const devApps = {
	'/docs/': { target: DEV_DOCS, ws: true },
	'/catalog/': { target: DEV_CATALOG, ws: true },
	'/__catalog/': { target: DEV_CATALOG },
}

/**
 * The header (src/page/SiteTop.svelte, the docs' header too) drawn as HTML into index.html's
 * `<!--site-top-->`, so it shows with scripts off, with its props beside it for main.ts to hydrate
 * it with. The dev server draws it with its own SSR; a build starts one just for this.
 */
let drawer: ViteDevServer | undefined
async function drawTop(own: Record<string, string>, server?: ViteDevServer) {
	const props = { demo: own.DEMO_URL, docs: own.DOCS_URL, repo: own.REPO_URL }
	const ssr =
		server ??
		(drawer ??= await createServer({
			root: fileURLToPath(new URL('.', import.meta.url)),
			configFile: false,
			logLevel: 'error',
			appType: 'custom',
			server: { middlewareMode: true, hmr: false, ws: false },
			// Every dependency goes through Vite, as in the page's own build: Node can't load the
			// .svelte files Svelte libraries ship, and under Vitest (the deploy test's build) the
			// kit's plugin leaves barrel imports whole, which reach more of them.
			ssr: { noExternal: true },
			plugins: [svelte(), parasol({ icons: 'src/app-icons.ts' })],
		}))
	const { renderTop } = (await ssr.ssrLoadModule('/src/page/top-server.ts')) as typeof import('./src/page/top-server')
	const json = JSON.stringify(props).replaceAll('&', '&amp;').replaceAll("'", '&#39;')
	return { body: renderTop(props), props: json }
}

/**
 * Fills `%DEMO_URL%` and the like in the HTML from site.config.mjs, and `%THEME_COLORS%` from the kit's tokens; keeps
 * or drops the npm-only parts; draws the header.
 */
const siteLinks = (): Plugin => ({
	name: 'site-links',
	transformIndexHtml: async (html, ctx) => {
		const own = ctx.server ? { ...fills, DEMO_URL: DEV_DEMO_URL, DOCS_URL: process.env.SITE_DOCS_URL ?? './docs/', CATALOG_URL: process.env.SITE_CATALOG_URL ?? './catalog/' } : fills
		let out = gate(html).replace(/%([A-Z_]+)%/g, (all, key: string) => own[key] ?? all)
		if (out.includes('<!--site-top-->')) {
			const top = await drawTop(own, ctx.server)
			out = out.replace('<div class="lp-top" id="site-top"><!--site-top--></div>', () => `<div class="lp-top" id="site-top" data-props='${top.props}'>${top.body}</div>`)
		}
		return out
	},
	closeBundle: async () => {
		await drawer?.close()
		drawer = undefined
	},
})

/**
 * The Look lab (dev server only; a build has none of it): lab-boot.js written into the page's <head>,
 * so the looks picked in the lab (LookLab.svelte) are on <html> before the first paint, with their
 * stylesheet (lab.css) and two of the kit's look masks (its dither band and grain, from look.css,
 * where they're scoped to the shell) as variables.
 */
const lab = (): Plugin => ({
	name: 'site-look-lab',
	apply: 'serve',
	transformIndexHtml: {
		order: 'pre',
		handler(html, ctx) {
			if (!ctx.filename.endsWith('index.html') || ctx.filename.endsWith('demos.html')) return html
			const look = readFileSync(new URL('../../packages/ui/styles/look.css', import.meta.url), 'utf8')
			const mask = (name: string) => look.match(new RegExp(`--parasol-look-${name}: (url\\([^;]+\\));`))?.[1] ?? 'none'
			const boot = readFileSync(new URL('./src/page/lab-boot.js', import.meta.url), 'utf8')
			const head = `<style>:root{--lab-dither:${mask('dither-mask')};--lab-grain:${mask('grain')}}</style><link rel="stylesheet" href="./src/page/lab.css" /><script>${boot}</script>`
			return html.replace('</head>', `${head}</head>`)
		},
	},
})

/**
 * The Data views section's Dataset menu: the bench's data (apps/bench/README.md, "The data"), read
 * with the bench's own loader. SITE_DATA_URL (else BENCH_DATA_URL) is an https:// address or a
 * folder; unset, the bench's folder (apps/bench/data). SITE_MEDIA_URL (else BENCH_MEDIA_URL) is where
 * its pictures and texts come from, when a version reuses an earlier one's media. The dev server serves a folder at
 * /bench-data. A build has the data only from an https:// address (the bench's data host, whose CORS
 * lets in the origin the bench is served from, the landing page's own), and with none, the section
 * shows its built-in artworks without a Dataset menu.
 */
const benchDatasets = (): Plugin => {
	const env = process.env
	const where = benchData({ ...env, BENCH_DATA_URL: env.SITE_DATA_URL ?? env.BENCH_DATA_URL }) as { url?: string; dir?: string }
	const local = !!where.dir && existsSync(join(where.dir, 'index.json'))
	return {
		name: 'site-bench-data',
		config: (_, { command }) => {
			const data = where.url ?? (command === 'serve' && local ? '/bench-data' : null)
			const media = data && mediaAddress({ BENCH_MEDIA_URL: env.SITE_MEDIA_URL ?? env.BENCH_MEDIA_URL }, data)
			return { define: { __SITE_DATA__: JSON.stringify(data), __SITE_MEDIA__: JSON.stringify(media) } }
		},
		configureServer(server) {
			if (local) server.middlewares.use('/bench-data', guarded(server, serveFolder(where.dir)))
		},
	}
}

// The pages by full path, so a build started from another folder (the first-load test's) finds them.
export default defineConfig({
	base: './',
	// markup(): the dev server's source search and source tags for markup mode (DevMenu.svelte); a build carries none of it.
	// Two pages and nothing else: an unknown path is a 404 rather than the home page again, so a relative link can't nest (/demo/demo/…).
	appType: 'mpa',
	// icons: the page's own icon bundle (src/app-icons.ts), so no icon waits on Iconify's API.
	plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts' }), markup({ paths: ['apps/site'] }), siteLinks(), lab(), benchDatasets()],
	server: { port: Number(process.env.PORT) || 5880, strictPort: true, proxy: devApps },
	// The calendar's date library, bundled when the dev server starts: found later (the Calendar tab
	// loads it on demand), Vite re-bundles mid-session and the tab can fail with "Outdated Optimize Dep".
	optimizeDeps: { include: ['@internationalized/date'] },
	build: { target: 'esnext', modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'demos.html'].map((page) => fileURLToPath(new URL(page, import.meta.url))) } },
})
