/**
 * Parasol Bench, an app on Parasol UI.
 *
 *   npm run dev -w bench     → http://localhost:5870
 *   npm run build -w bench   → apps/bench/dist/
 *
 * The data comes from BENCH_DATA_URL (scripts/bench-data.mjs): a folder served at /data, or an address.
 */
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { benchDataPlugin } from './scripts/bench-data.mjs'

export default defineConfig({
	base: './',
	plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts' }), benchDataPlugin()],
	server: { port: Number(process.env.PORT) || 5870, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false }, chunkSizeWarningLimit: 4000 },
})
