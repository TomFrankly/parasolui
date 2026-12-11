/**
 * The kit's Vite plugin. Every app on @parasolui/ui adds it:
 *
 *   import { parasol } from '@parasolui/ui/vite'
 *   export default defineConfig({ plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts' })] })
 *
 * - `icons`: the app's icon module (it registers its icons with Iconify), which the kit's ParasolIcon
 *   imports as `#app-icons`. Left out, icons are fetched from Iconify's API as they're drawn.
 * - Flourish flags: each piece in ../flourishes/<id>.json has a `default`; `flag('<id>')` in the
 *   kit reads them from `__PARASOL_FLOURISH_DEFAULTS__`, which this defines. `flourishes: { id: bool }`
 *   overrides a default for one app.
 * - `theme`: `{ key, fallback?, darkClass? }`, the options the app gives `createTheme`. The saved theme goes on <html>
 *   from a small script at the top of index.html's <head> (theme-boot.mjs), and a theme that isn't in parasol.css has its
 *   file fetched before the first frame, so a reload paints in the saved theme with no flash of the default.
 * - Markup mode lives in its own package now: `@parasolui/markup`, with its own plugin (`@parasolui/markup/vite`).
 * - Direct imports (./barrels.mjs): on the dev server, `import { A } from '@parasolui/ui/desktop'` (or any
 *   index that only re-exports) is served as an import of A's own file, so a page doesn't wait for
 *   every module the index names. A build is unchanged. `directImports: false` turns it off;
 *   `directImports: 'always'` does it in a build too, for an app that puts modules in chunks by hand
 *   (`manualChunks`): there an index import takes every module the index names into the chunk.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { directImports } from './barrels.mjs'
import { themeBootScript } from './theme-boot.mjs'

const here = dirname(fileURLToPath(import.meta.url))

/** Each flourish's default, from the registry. */
export function flourishDefaults(dir = resolve(here, 'flourishes')) {
	const out = {}
	for (const file of readdirSync(dir)) {
		if (!file.endsWith('.json')) continue
		const piece = JSON.parse(readFileSync(resolve(dir, file), 'utf8'))
		if (typeof piece.id === 'string' && typeof piece.default === 'boolean') out[piece.id] = piece.default
	}
	return out
}

/**
 * @param {{ icons?: string, flourishes?: Record<string, boolean>, directImports?: boolean | 'always', theme?: import('./theme-boot.mjs').ThemeBootOptions }} [options]
 */
export function parasol({ icons, flourishes = {}, directImports: direct = true, theme } = {}) {
	const imports = direct ? directImports() : null
	let serving = false
	return {
		name: 'parasol',
		config(config, { command }) {
			// Vitest serves too, but a test that mocks an index needs its imports left as they are.
			serving = (command === 'serve' || direct === 'always') && !process.env.VITEST
			const root = resolve(config.root ?? process.cwd())
			return {
				define: {
					__PARASOL_FLOURISH_DEFAULTS__: JSON.stringify({ ...flourishDefaults(), ...flourishes }),
				},
				resolve: {
					alias: [{ find: '#app-icons', replacement: icons ? resolve(root, icons) : resolve(here, 'src/app-icons.ts') }],
				},
			}
		},
		transform(code, id) {
			return serving ? imports?.transform.call(this, code, id) : null
		},
		handleHotUpdate(ctx) {
			imports?.handleHotUpdate(ctx)
		},
		transformIndexHtml() {
			return theme ? [{ tag: 'script', children: themeBootScript(theme), injectTo: 'head-prepend' }] : []
		},
	}
}
