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
	`--lp-bg:${t.background};--lp-ink:${t.foregroundStrong};--lp-soft:${t.mutedForeground};--lp-line:${t.border};--lp-live:${t.successText};--lp-accent:${t.primaryText}` +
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
/** The Themes section's swatches, in the kit picker's groups: each theme's background, text and accent from its tokens, as a small chip. */
const swatch = (t: Theme) => {
	const c = native[t]
	return `<button type="button" class="lp-swatch" data-theme="${t}" aria-pressed="false"><span class="lp-chip" style="--chip-bg:${c.background};--chip-ink:${c.foregroundStrong};--chip-accent:${c.primarySolid}"><i></i><i></i></span><span class="lp-swatch-name">${themeInfo[t].label}</span></button>`
}
const swatches = GROUPS.map((g) => `<div class="lp-theme-group" role="group" aria-labelledby="themes-${g.id}"><h3 id="themes-${g.id}">${g.label}</h3><div class="lp-swatches">${g.themes.map(swatch).join('')}</div></div>`).join('')
/** The kit's version, for the footer. */
const kit = JSON.parse(readFileSync(new URL('../../packages/ui/package.json', import.meta.url), 'utf8')) as { version: string }
const fills: Record<string, string> = { ...site, THEME_COLORS: themes + stills, THEME_SWATCHES: swatches, VERSION: kit.version }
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
