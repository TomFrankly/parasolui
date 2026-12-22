import { defineConfig } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'

export default defineConfig({
	plugins: [svelte(), tailwindcss(), parasol({ icons: false })],
	worker: { format: 'es' },
	build: { target: 'esnext' },
})
