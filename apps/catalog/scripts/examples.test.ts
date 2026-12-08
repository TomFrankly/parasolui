// @vitest-environment node
// The example files (scripts/examples.mjs).
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain JS, no types
import { exampleFiles, exampleOf } from './examples.mjs'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')

describe('examples', () => {
	const load = (f: string) => JSON.parse(readFileSync(join(repo, 'apps/catalog/src/data', f), 'utf8')).entries as { id: string; kind: string }[]
	const entries = [...load('catalog.json'), ...load('tokens.json')]
	const files: Map<string, string> = exampleFiles(repo)

	it('every example file is for an entry that exists', () => {
		const ids = new Set(entries.map((e) => e.id))
		expect([...files.keys()].filter((id) => !ids.has(id))).toEqual([])
	})

	it('every counter-example has the example that shows it', () => {
		const dir = join(repo, 'apps/catalog/src/examples')
		for (const kind of readdirSync(dir, { withFileTypes: true })) {
			if (!kind.isDirectory()) continue
			const names = readdirSync(join(dir, kind.name))
			for (const f of names.filter((n) => n.endsWith('.dont.svelte'))) {
				const main = f.replace('.dont.svelte', '.svelte')
				expect(names, `${kind.name}/${f}`).toContain(main)
				expect(readFileSync(join(dir, kind.name, main), 'utf8'), `${kind.name}/${main} imports its counter-example`).toContain(`./${f}`)
			}
		}
	})

	it('knows which kinds draw their own', () => {
		expect(exampleOf({ id: 'theme:dark', kind: 'theme' }, files)).toBe('built-in')
		expect(exampleOf({ id: 'part:button', kind: 'part' }, files)).toMatch(/examples\/part\/button\.svelte$/)
		expect(exampleOf({ id: 'part:actionregistry', kind: 'part' }, files)).toMatch(/commandpalette\.svelte$/)
		expect(exampleOf({ id: 'rule:0', kind: 'rule' }, files)).toBeNull()
	})
})
