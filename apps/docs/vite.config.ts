/**
 * Parasol UI's docs: the repo's docs/ folder as a site (scripts/docs-plugin.mjs reads it).
 *
 *   npm run dev -w docs     → http://localhost:5357/docs/
 *   npm run build -w docs   → apps/docs/dist/, a prerendered page per doc, served at /docs/
 *
 * Edit mode and markup mode are the dev server's only: a build carries neither.
 */
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { markup } from '@parasolui/markup/vite'
import { docsPlugin } from './scripts/docs-plugin.mjs'
import { THEME } from './src/theme-options'

export default defineConfig({
	plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts', theme: THEME }), markup({ paths: ['apps', 'packages', 'docs'] }), docsPlugin()],
	server: { port: Number(process.env.PORT) || 5357, strictPort: true, fs: { allow: ['../..'] } },
	// The prerender's SSR build bundles its packages: bits-ui and the kit ship .svelte files Node can't load.
	ssr: { noExternal: true },
	build: { target: 'esnext', modulePreload: { polyfill: false }, chunkSizeWarningLimit: 4000 },
})
