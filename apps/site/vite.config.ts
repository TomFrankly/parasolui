import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { dark, light } from '@parasolui/tokens/native'
import { fileURLToPath } from 'node:url'
import { site } from './site.config.mjs'

/**
 * The page's few colors, from the kit's light and dark themes, so the page never writes a color of
 * its own. Dark is the `dark` class the page's first script sets; with scripts off, it follows the
 * system's setting directly, as the hero's still picture does.
 */
const colors = (t: typeof light) => `--lp-bg:${t.background};--lp-ink:${t.foregroundStrong};--lp-soft:${t.mutedForeground};--lp-line:${t.border};--lp-live:${t.successText}`
const themes = `:root{${colors(light)}}:root.dark{${colors(dark)}}@media (scripting:none) and (prefers-color-scheme:dark){:root{${colors(dark)}}}`
const fills: Record<string, string> = { ...site, THEME_COLORS: themes }

/** Fills `%DEMO_URL%` and the like in the HTML from site.config.mjs, and `%THEME_COLORS%` from the kit's tokens. */
const siteLinks = (): Plugin => ({
	name: 'site-links',
	transformIndexHtml: (html) => html.replace(/%([A-Z_]+)%/g, (all, key: string) => fills[key] ?? all),
})

// The pages by full path, so a build started from another folder (the first-load test's) finds them.
export default defineConfig({
	base: './',
	plugins: [svelte(), tailwindcss(), parasol(), siteLinks()],
	server: { port: Number(process.env.PORT) || 5880, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'demos.html'].map((page) => fileURLToPath(new URL(page, import.meta.url))) } },
})
