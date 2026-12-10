/**
 * The Parasol UI catalog: the example app that ships with the kit. It lists every component, rule,
 * theme and flourish in the repo, and it's built only from @parasolui/ui and @parasolui/tokens.
 *
 *   npm run dev     → http://localhost:5330
 *   npm run build   → apps/catalog/dist/
 */
import { existsSync } from 'node:fs'
import { defineConfig, type PluginOption } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { parasol } from '@parasolui/ui/vite'
import { markup } from '@parasolui/markup/vite'
import { codeChecksPlugin } from './scripts/code-checks.mjs'
import { saveTokensPlugin } from './scripts/token-edits.mjs'
import { relayPlugin } from './scripts/relay.mjs'
import { keptPlugin } from './scripts/kept.mjs'
import { museumPlugin } from './scripts/museum.mjs'
import { exampleAlsoPlugin } from './scripts/example-also.mjs'

const repo = new URL('../..', import.meta.url).pathname
const src = new URL('./src/', import.meta.url).pathname

/**
 * The dev-server side of the pages src/private/ adds (extras.svelte.ts), for a copy of the catalog
 * that has them: each plugin's file, and the name it exports.
 */
const PRIVATE_PLUGINS = [
	['./scripts/tasks.mjs', 'tasksPlugin'],
	['./scripts/reports.mjs', 'reportsPlugin'],
]
const privatePlugins: PluginOption[] = []
for (const [file, name] of PRIVATE_PLUGINS) {
	// By full address: Vite runs this config from a bundled copy elsewhere, so a relative import misses.
	const url = new URL(file, import.meta.url)
	if (existsSync(url)) privatePlugins.push((await import(/* @vite-ignore */ url.href))[name](repo))
}

/**
 * Everything the catalog's window imports up front (main.ts and App.svelte, and all they import)
 * goes in one chunk. The examples each load on their own (src/examples/index.ts), and without this
 * the build splits what the window shares with them into a couple of hundred small chunks.
 */
function bootChunk() {
	let boot: Set<string> | null = null
	return (id: string, { getModuleInfo }: { getModuleInfo: (id: string) => { importedIds: readonly string[] } | null }) => {
		if (!boot) {
			boot = new Set()
			const walk = (at: string) => {
				if (boot!.has(at)) return
				boot!.add(at)
				for (const next of getModuleInfo(at)?.importedIds ?? []) walk(next)
			}
			walk(`${src}main.ts`)
			walk(`${src}App.svelte`)
		}
		return boot.has(id) ? 'boot' : undefined
	}
}

export default defineConfig({
	base: './',
	plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts', directImports: 'always' }), markup({ paths: ['apps', 'packages', ':!apps/catalog/src/data'] }), saveTokensPlugin(repo), codeChecksPlugin(repo), ...privatePlugins, relayPlugin(), keptPlugin(new URL('.', import.meta.url).pathname), museumPlugin(), exampleAlsoPlugin(repo)],
	server: { port: Number(process.env.PORT) || 5330, strictPort: true },
	build: { target: 'esnext', modulePreload: { polyfill: false }, chunkSizeWarningLimit: 4000, rollupOptions: { output: { manualChunks: bootChunk() } } },
})
