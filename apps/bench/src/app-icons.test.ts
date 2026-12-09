// @vitest-environment node
import { expect, test } from 'vitest'
import { icons as lucide } from '@iconify-json/lucide'
import { EXTRA } from './app-icon-names'

test('data/lucide-extra.json is the Lucide icons the bench names', async () => {
	// A renamed icon is an alias of its new name's data (`triangle-alert`).
	const data = (name: string) => lucide.icons[name] ?? lucide.icons[lucide.aliases?.[name]?.parent ?? '']
	const icons = Object.fromEntries(EXTRA.filter((name) => data(name)).map((name) => [name, data(name)]))
	expect(Object.keys(icons)).toHaveLength(new Set(EXTRA).size)
	const json = JSON.stringify({ width: lucide.width ?? 24, height: lucide.height ?? 24, icons }, null, '\t') + '\n'
	await expect(json).toMatchFileSnapshot('./data/lucide-extra.json')
})
