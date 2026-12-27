import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { benchDataPlugin } from './scripts/bench-data.mjs'
import { THEME } from './src/theme-options'

// The base path (BENCH_BASE) and the data's address (BENCH_DATA_URL) come from benchDataPlugin. `theme` is
// App.svelte's createTheme options (src/theme-options.ts): the saved theme, or the default, goes on the page before it paints.
export default defineConfig({
	plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts', theme: THEME }), benchDataPlugin()],
	server: { port: Number(process.env.PORT) || 5870, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false } },
})
