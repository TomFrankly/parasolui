/**
 * The starter: the smallest app on Parasol UI. Copy this folder to start a new app (docs/getting-started.md).
 *
 *   npm run dev -w starter     → http://localhost:5345
 *   npm run build -w starter   → apps/starter/dist/
 */
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { THEME } from './src/theme-options'

export default defineConfig({
	plugins: [
		svelte(),
		// Tailwind 4 builds the utility classes the app's and the kit's components use (app.css says where to look).
		tailwindcss(),
		parasol({
			// The app's icon module. The kit's ParasolIcon imports it as `#app-icons`, so the icons it
			// registers draw at once. Left out, every icon is fetched from the Iconify API as it's drawn.
			icons: 'src/app-icons.ts',
			// The same options App.svelte gives createTheme: the plugin adds a script to index.html's <head> that
			// puts the saved theme on the page before the first frame, so a reload doesn't flash the default theme.
			theme: THEME,
		}),
	],
	// A fixed port, so the address doesn't change between runs. Give a new app a port of its own.
	server: { port: Number(process.env.PORT) || 5345, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false } },
})
