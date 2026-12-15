// @vitest-environment node
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { icons as lucide } from '@iconify-json/lucide'
import base from '@parasolui/ui/icons/base.json'
import { EXTRA } from './app-icon-names'

test('data/lucide-extra.json is the Lucide icons the page names', async () => {
	// A renamed icon is an alias of its new name's data (`triangle-alert`).
	const data = (name: string) => lucide.icons[name] ?? lucide.icons[lucide.aliases?.[name]?.parent ?? '']
	const icons = Object.fromEntries(EXTRA.filter((name) => data(name)).map((name) => [name, data(name)]))
	expect(Object.keys(icons)).toHaveLength(new Set(EXTRA).size)
	const json = JSON.stringify({ width: lucide.width ?? 24, height: lucide.height ?? 24, icons }, null, '\t') + '\n'
	await expect(json).toMatchFileSnapshot('./data/lucide-extra.json')
})

test('every icon named in the page and its demos is bundled', () => {
	const here = fileURLToPath(new URL('.', import.meta.url))
	const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]))
	const bundled = new Set([...Object.keys(base), ...EXTRA.map((name) => `lucide:${name}`)])
	const missing = new Set<string>()
	for (const file of walk(here).filter((f) => /\.(svelte|ts|js|json)$/.test(f) && !f.includes('.test.') && !f.endsWith('lucide-extra.json'))) {
		for (const [, name] of readFileSync(file, 'utf8').matchAll(/['"`]((?:lucide|tabler|simple-icons|akar-icons|lineicons|ph|mdi):[a-z0-9-]+)['"`]/g)) {
			if (!bundled.has(name)) missing.add(`${name} (${file.slice(here.length)})`)
		}
	}
	// Add a Lucide name to app-icon-names.ts; another set's icon needs its data copied in, or a Lucide one in its place.
	expect([...missing]).toEqual([])
})
