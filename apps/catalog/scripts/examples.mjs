/**
 * Which entries have an example, read from src/examples the same way the app does
 * (src/examples/index.ts), for the terminal: `npm run catalog -- examples`.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const BUILT_IN = new Set(['token', 'theme', 'check'])

/** Entry id → the file that shows it. */
export function exampleFiles(repo) {
	const dir = resolve(repo, 'apps/catalog/src/examples')
	const out = new Map()
	for (const kind of readdirSync(dir, { withFileTypes: true })) {
		if (!kind.isDirectory()) continue
		for (const f of readdirSync(resolve(dir, kind.name))) {
			if (!f.endsWith('.svelte') || f.endsWith('.dont.svelte')) continue
			const file = `apps/catalog/src/examples/${kind.name}/${f}`
			out.set(`${kind.name}:${f.slice(0, -'.svelte'.length)}`, file)
			const also = /export const also\s*=\s*\[([^\]]*)\]/.exec(readFileSync(resolve(repo, file), 'utf8'))
			for (const m of also?.[1].matchAll(/['"]([^'"]+)['"]/g) ?? []) out.set(m[1], file)
		}
	}
	return out
}

/** `built-in` for a kind whose page draws it, the file for one with its own, else null. */
export const exampleOf = (entry, files) => (BUILT_IN.has(entry.kind) ? 'built-in' : (files.get(entry.id) ?? null))
