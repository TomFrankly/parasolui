import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { dark, light, theme as native } from '@parasolui/tokens/native'
import { themeInfo, themes as kitThemes, type Theme } from '@parasolui/tokens/themes'
import { GROUPS } from './src/page/themes'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { published, site } from './site.config.mjs'

/**
 * The page's few colors, from the kit's light and dark themes, so the page never writes a color of
 * its own. Dark is the `dark` class the page's first script sets; with scripts off, it follows the
 * system's setting directly, as the hero's still picture does.
 */
const colors = (t: typeof light) =>
	`--lp-bg:${t.background};--lp-ink:${t.foregroundStrong};--lp-fg:${t.foreground};--lp-soft:${t.mutedForeground};--lp-line:${t.border};--lp-live:${t.successText};--lp-accent:${t.primaryText}` +
	// The kit's primary Button (its `primary` tone): the page's main actions.
	`;--lp-primary:${t.primarySolid};--lp-primary-ink:${t.primarySolidForeground};--lp-primary-hover:${t.primarySolidHover};--lp-primary-pressed:${t.primarySolidPressed}`
const themes = `:root{${colors(light)}}:root.dark{${colors(dark)}}@media (scripting:none) and (prefers-color-scheme:dark){:root{${colors(dark)}}}`
/**
 * The hero's still exists in Light and Dark only, picked by the computer's setting. Once the kit puts
 * any other theme on the page (or the other of the two), the still is hidden and the frame shows the
 * theme's background until the live app fades in over it.
 */
const others = kitThemes.filter((t) => t !== 'light' && t !== 'dark').map((t) => `.parasol-${t}`)
const stills = `:root:is(${others.join(',')}) .lp-still{visibility:hidden}@media (prefers-color-scheme:dark){:root.light-mode .lp-still{visibility:hidden}}@media not (prefers-color-scheme:dark){:root.dark-mode .lp-still{visibility:hidden}}`
/**
 * The Themes section's list, in the kit picker's groups (a grouped listbox, main.ts): each theme's
 * name after a swatch of its background and accent colors from its tokens.
 */
const option = (t: Theme, i: number) => {
	const c = native[t]
	return `<li role="option" class="lp-theme-opt parasol-focus-inset" id="theme-${t}" data-theme="${t}" aria-selected="false" tabindex="${i === 0 ? 0 : -1}"><span class="lp-dot" style="--dot-bg:${c.background};--dot-accent:${c.primarySolid}"></span><span class="lp-theme-name">${themeInfo[t].label}</span><svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></li>`
}
let n = 0
const themeList = GROUPS.map((g) => `<ul role="group" aria-labelledby="themes-${g.id}"><li role="presentation" class="lp-theme-h" id="themes-${g.id}">${g.label}</li>${g.themes.map((t) => option(t, n++)).join('')}</ul>`).join('')
/** The kit's version, for the footer. */
const kit = JSON.parse(readFileSync(new URL('../../packages/ui/package.json', import.meta.url), 'utf8')) as { version: string }
const fills: Record<string, string> = { ...site, THEME_COLORS: themes + stills, THEME_LIST: themeList, VERSION: kit.version }
/** `<!-- if:published -->…<!-- end:published -->` (and `unpublished`) in the HTML: kept or left out by site.config.mjs's `published`. */
const gate = (html: string) =>
	html.replace(/[ \t]*<!-- if:(published|unpublished)\b[^>]*-->\n?([\s\S]*?)[ \t]*<!-- end:\1 -->\n?/g, (_, when: string, body: string) => ((when === 'published') === published ? body : ''))

/** Fills `%DEMO_URL%` and the like in the HTML from site.config.mjs, and `%THEME_COLORS%` from the kit's tokens; keeps or drops the npm-only parts. */
const siteLinks = (): Plugin => ({
	name: 'site-links',
	transformIndexHtml: (html) => gate(html).replace(/%([A-Z_]+)%/g, (all, key: string) => fills[key] ?? all),
})

// The pages by full path, so a build started from another folder (the first-load test's) finds them.
export default defineConfig({
	base: './',
	plugins: [svelte(), tailwindcss(), parasol(), siteLinks()],
	server: { port: Number(process.env.PORT) || 5880, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'demos.html'].map((page) => fileURLToPath(new URL(page, import.meta.url))) } },
})
