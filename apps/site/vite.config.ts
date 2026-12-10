import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'

export default defineConfig({
	base: './',
	plugins: [svelte(), tailwindcss(), parasol()],
	server: { port: Number(process.env.PORT) || 5880, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false } },
})
