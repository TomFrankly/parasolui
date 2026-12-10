import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { site } from './site.config.mjs'

/** Fills `%DEMO_URL%` and the like in the HTML from site.config.mjs. */
const siteLinks = (): Plugin => ({
	name: 'site-links',
	transformIndexHtml: (html) => html.replace(/%([A-Z_]+)%/g, (all, key: keyof typeof site) => site[key] ?? all),
})

export default defineConfig({
	base: './',
	plugins: [svelte(), tailwindcss(), parasol(), siteLinks()],
	server: { port: Number(process.env.PORT) || 5880, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false }, rollupOptions: { input: ['index.html', 'demos.html'] } },
})
