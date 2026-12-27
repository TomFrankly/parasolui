import { describe, expect, it, vi } from 'vitest'

// In Persian, as in Arabic, Hindi and many other languages, the compare contradicts itself over these digits. English's doesn't.
vi.hoisted(() => {
	const Real = Intl.Collator
	vi.stubGlobal('Intl', Object.create(Intl, { Collator: { value: function (locale: string | undefined, options: Intl.CollatorOptions) { return new Real(locale ?? 'fa', options) } } }))
})
import { MemorySource } from '../sources/memory.svelte'
import { collator } from './as-text'
import type { Field } from './model'
import { runQuery } from './query'
import { makeView } from './view'

const FIELDS: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }]
const TEXTS = ['۲', '۰a', '۰۲b', '1۳', '١٣', '١०۲', '1०a', '1०٣١', '12', '٢a', '٣a۲', '٢१', 'a', 'b1', '7', '100']

describe('a sort by texts with digits of another script', () => {
	it('has texts that each go before the next, in a circle', () => {
		expect([['۲', '۰a'], ['۰a', '۰۲b'], ['۲', '۰۲b']].map(([a, b]) => Math.sign(collator.compare(a, b)))).toEqual([1, 1, -1])
	})
	it('is what a source just made of the same rows gives, whatever was edited before', () => {
		let seed = 3
		const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n)
		const view = makeView(FIELDS, { sorts: [{ field: 'name', dir: 'asc' }] })
		for (let round = 0; round < 40; round++) {
			const s = new MemorySource(FIELDS, Array.from({ length: 25 }, (_, i) => ({ id: `r${i}`, values: { name: TEXTS[rnd(TEXTS.length)] } })))
			runQuery(s, view)
			for (let k = 0; k < 6; k++) {
				s.write([{ row: `r${rnd(25)}`, field: 'name', value: TEXTS[rnd(TEXTS.length)] }])
				const fresh = new MemorySource(FIELDS, s.data.map((r) => ({ id: r.id, values: { ...r.values } })))
				expect(runQuery(s, view).rows, `${round}/${k}`).toEqual(runQuery(fresh, view).rows)
			}
		}
	})
})
