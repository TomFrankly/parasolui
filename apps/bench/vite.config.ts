import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { benchDataPlugin } from './scripts/bench-data.mjs'

// The base path (BENCH_BASE) and the data's address (BENCH_DATA_URL) come from benchDataPlugin.
export default defineConfig({
	plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts' }), benchDataPlugin()],
	server: { port: Number(process.env.PORT) || 5870, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false } },
})
