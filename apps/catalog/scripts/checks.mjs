/**
 * The token checks, from Node: bundles src/checks.ts (the code the app runs) and gives it the
 * catalog's token data as it stands on disk. Used by `npm run catalog -- check` and by Save.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

const load = async () =>
	(await import('esbuild')).build({
		stdin: { contents: `export * from './src/checks.ts'\nexport { themeInfo } from '@parasolui/tokens/themes'`, resolveDir: resolve(here, '..'), loader: 'ts' },
		bundle: true,
		write: false,
		format: 'esm',
		platform: 'neutral',
		logLevel: 'silent',
	}).then((r) => import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`))

/** Every finding in every theme, and the helpers to read them (src/checks.ts), from the files as they stand. */
export async function tokenChecks() {
	const mod = await load()
	const tokens = JSON.parse(readFileSync(resolve(here, '../src/data/tokens.json'), 'utf8')).entries
	return { ...mod, findings: mod.runChecks({ tokens, themes: mod.themeInfo }) }
}
