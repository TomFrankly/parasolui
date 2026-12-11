import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { markup } from '@parasolui/markup/vite'
import { dark, light, theme as native } from '@parasolui/tokens/native'
import { themeInfo, themes as kitThemes, type Theme } from '@parasolui/tokens/themes'
import { GROUPS } from './src/page/themes'
import { PAGE_DEMOS } from './src/page/demos'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync } from 'node:fs'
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
	return `<li role="option" class="lp-theme-opt parasol-focus-inset" id="theme-${t}" data-theme="${t}" data-scheme="${themeInfo[t].scheme}" aria-selected="false" tabindex="${i === 0 ? 0 : -1}"><span class="lp-dot" style="--dot-bg:${c.background};--dot-ink:${c.foregroundStrong};--dot-accent:${c.primarySolid}"><i></i><i></i></span><span class="lp-theme-name">${themeInfo[t].label}</span><svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></li>`
}
let n = 0
const themeList = GROUPS.map((g) => `<ul role="group" aria-labelledby="themes-${g.id}"><li role="presentation" class="lp-theme-h" id="themes-${g.id}">${g.label}</li>${g.themes.map((t) => option(t, n++)).join('')}</ul>`).join('')
/**
 * The demos' tabs, cards and footer links, from src/page/demos.ts: those ready, whose folder has an App.svelte,
 * the first one chosen. A card whose thumbnails aren't taken yet (scripts/stills.mjs) shows an empty frame.
 */
const demos = PAGE_DEMOS.filter((d) => !d.soon && existsSync(new URL(`./src/demos/${d.id}/App.svelte`, import.meta.url)))
const has = (file: string) => existsSync(new URL(`./public/hero/${file}`, import.meta.url))
const demoTabs = demos
	.map((d, i) => `<button type="button" class="lp-tab parasol-focus-inset" role="tab" id="tab-${d.id}" data-demo="${d.id}" aria-selected="${i === 0}" aria-controls="hero" aria-label="${d.name}"${i ? ' tabindex="-1"' : ''}><svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true">${d.icon}</svg><span>${d.name}</span></button>`)
	.join('')
/** An empty picture, for the cards a sideways row starts with out of sight: main.ts drops it as each comes near. */
const blank = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='
const thumb = (id: string, i: number) => {
	const at = (t: string, x: string) => `./hero/thumb-${id}-${t}${x}.webp`
	if (!has(`thumb-${id}-light.webp`)) return '<span class="lp-thumb"></span>'
	// css-size-in-js-ok: the media query of the HTML's own <source>, where the cards become a sideways row.
	const wait = i > 1 ? `<source media="(max-width: 1080px)" srcset="${blank}" data-wait />` : ''
	return `<picture class="lp-thumb">${wait}<source media="(prefers-color-scheme: dark)" srcset="${at('dark', '')} 1x, ${at('dark', '@2x')} 2x" width="384" height="240" type="image/webp" /><img src="${at('light', '')}" srcset="${at('light', '')} 1x, ${at('light', '@2x')} 2x" width="384" height="240" alt="" loading="lazy" decoding="async" /></picture>`
}
const demoCards = demos
	.map((d, i) => `<button type="button" class="lp-demo" data-demo="${d.id}" aria-pressed="${i === 0}">${thumb(d.id, i)}<span class="lp-demo-name">${d.name}</span><span class="lp-demo-line">${d.line}</span></button>`)
	.join('')
const demoLinks = demos.map((d) => `<li><a href="${site.FULL_DEMO_URL}?demo=${d.id}">${d.name}</a></li>`).join('')
/** The kit's version, for the footer. */
const kit = JSON.parse(readFileSync(new URL('../../packages/ui/package.json', import.meta.url), 'utf8')) as { version: string }
const fills: Record<string, string> = { ...site, THEME_COLORS: themes + stills, THEME_LIST: themeList, DEMO_TABS: demoTabs, DEMO_CARDS: demoCards, DEMO_LINKS: demoLinks, FIRST_DEMO: demos[0].id, VERSION: kit.version }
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
	// markup(): the dev server's source search and source tags for markup mode (DevMenu.svelte); a build carries none of it.
	plugins: [svelte(), tailwindcss(), parasol(), markup({ paths: ['apps/site'] }), siteLinks()],
	server: { port: Number(process.env.PORT) || 5880, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'demos.html'].map((page) => fileURLToPath(new URL(page, import.meta.url))) } },
})
