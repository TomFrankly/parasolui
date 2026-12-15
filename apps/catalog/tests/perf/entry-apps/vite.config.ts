// The small apps entry-js.spec.ts builds, one entry at a time, as an app on the kit would.
import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'

export default defineConfig({
	base: './',
	plugins: [svelte(), tailwindcss(), parasol({ icons: false })],
	build: { target: 'esnext', modulePreload: { polyfill: false } },
})
