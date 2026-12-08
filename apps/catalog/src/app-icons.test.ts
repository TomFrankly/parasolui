// @vitest-environment node
import { expect, test } from 'vitest'
import { icons as lucide } from '@iconify-json/lucide'
import { EXTRA } from './app-icon-names'

// The catalog registers these Lucide icons at start. It reads them from a copy of just these
// (data/lucide-extra.json, 16 KB) rather than the whole set (730 KB), so the copy must match.
test('data/lucide-extra.json is the Lucide icons the catalog names', async () => {
	const icons = Object.fromEntries(EXTRA.filter((name) => lucide.icons[name]).map((name) => [name, lucide.icons[name]]))
	const json = JSON.stringify({ width: lucide.width ?? 24, height: lucide.height ?? 24, icons }, null, '\t') + '\n'
	await expect(json).toMatchFileSnapshot('./data/lucide-extra.json')
})
