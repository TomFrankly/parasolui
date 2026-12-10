import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { dark, light } from '@parasolui/tokens/native'
import { site } from './site.config.mjs'

/** The page's few colors, from the kit's light and dark themes, so the page never writes a color of its own. */
const colors = (t: typeof light) => `--lp-bg:${t.background};--lp-ink:${t.foregroundStrong};--lp-soft:${t.mutedForeground};--lp-line:${t.border};--lp-live:${t.successText}`
const fills: Record<string, string> = { ...site, THEME_COLORS: `:root{${colors(light)}}:root.dark{${colors(dark)}}` }

/** Fills `%DEMO_URL%` and the like in the HTML from site.config.mjs, and `%THEME_COLORS%` from the kit's tokens. */
const siteLinks = (): Plugin => ({
	name: 'site-links',
	transformIndexHtml: (html) => html.replace(/%([A-Z_]+)%/g, (all, key: string) => fills[key] ?? all),
})

export default defineConfig({
	base: './',
	plugins: [svelte(), tailwindcss(), parasol(), siteLinks()],
	server: { port: Number(process.env.PORT) || 5880, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'demos.html'] } },
})
