// The values a row's page reads are that row's, found without an index of every row.
import { describe, expect, it } from 'vitest'
import type { MemoryRow } from '@parasolui/views'
import type { PageTexts } from './page-text.svelte'
import { PageSource, placeOf } from './page-source'
import { COLLECTIONS } from './schema'

const texts = { of: (): undefined => undefined, has: () => false, problem: (): undefined => undefined, retryable: () => false } as unknown as PageTexts

describe('a row found by its id', () => {
	it('is the one a search from the top finds, wherever the search starts', () => {
		let seed = 3
		const r = (m: number) => ((seed = (seed * 48271) % 2147483647), seed % m)
		for (let run = 0; run < 3000; run++) {
			const rows = Array.from({ length: r(12) }, (_, i) => ({ id: `r${i}` })).sort(() => r(3) - 1)
			const id = r(5) ? `r${r(12)}` : ['', 'none', 'R1'][r(3)]
			expect(placeOf(rows, id, r(16) - 2)).toBe(rows.findIndex((x) => x.id === id))
		}
	})

	it('gives its values as the rows are asked for in any order, replaced and removed', () => {
		let seed = 5
		const r = (m: number) => ((seed = (seed * 48271) % 2147483647), seed % m)
		const make = (n: number, v: number): MemoryRow[] => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, values: { title: `Title ${i} ${v}` } }))
		const s = new PageSource(texts, COLLECTIONS[0], [{ id: 'title', name: 'Title', type: 'text', primary: true }], make(40, 0))
		for (let step = 0; step < 600; step++) {
			if (!r(9)) s.load(make(r(60), step))
			const id = `a${r(60)}`
			expect(s.values(id)).toEqual(new Map(s.data.map((x) => [x.id, x.values])).get(id) ?? {})
		}
	})

	it('looks only beside the last one for the next row', () => {
		let reads = 0
		const rows = Array.from({ length: 5000 }, (_, i) => ({ get id() { return reads++, `r${i}` } }))
		expect(placeOf(rows, 'r2501', 2500)).toBe(2501)
		expect(reads).toBe(2)
	})
})
