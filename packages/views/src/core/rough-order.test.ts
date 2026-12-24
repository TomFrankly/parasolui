// A sort of many texts starts from a rough order: what it gives has to be what the locale's compare says.
import { describe, expect, it } from 'vitest'
import { ROUGH_FROM, roughly } from './rough-order'
import { runQuery, sortRows } from './query'
import { makeView } from './view'
import { MemorySource } from '../sources/memory.svelte'
import type { Field, Value } from './model'

let seed = 3
const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const BITS = ['a', 'B', 'é', 'É', 'ß', 'ss', 'æ', 'ae', 'Ñ', 'n', '\u0301', ' ', '-', '_', '.', ',', '0', '00', '007', '7', '10', '1,000', '9'.repeat(50), '🙂', '漢', 'あ', 'ö', 'Z', 'ال', '\u0000', '\u00ad', '\uffff', 'И', '½', '٣', '\ud800', 'ﬁ', '~', '·', '“']
const odd = () => Array.from({ length: rnd(7) }, () => BITS[rnd(BITS.length)]).join('')

describe('roughly', () => {
	it('gives each value once, nearly in order, so the compare is asked far less', () => {
		const texts = Array.from({ length: 5000 }, (_, i) => `${['The Night', 'Émile', 'a river', 'Zoë'][i % 4]} ${rnd(900)} ${odd()}`)
		const list = texts.map((_, i) => i).filter((i) => i % 7)
		const got = roughly(list, (i) => texts[i], compare)
		expect([...got].sort((a, b) => a - b)).toEqual(list)
		let asked = 0
		const cmp = (a: number, b: number) => (asked++, compare(texts[a], texts[b]))
		const from = (l: readonly number[]) => ((asked = 0), l.slice().sort(cmp), asked)
		expect(from(got) * 3).toBeLessThan(from(list))
	})

	it('changes nothing in a view: ties, empty values, rich text and a turned order come out as value by value', () => {
		const rich = (t: string): Value => ({ rich: [[{ text: t, bold: true }]] }) as unknown as Value
		const n = ROUGH_FROM + 4000
		const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'site', name: 'Site', type: 'url' }]
		const rows = Array.from({ length: n }, (_, i) => {
			const t = `${odd()}${i % 3 ? i % 19000 : ''}`
			return { id: `r${i}`, values: { ...(i % 50 ? { name: i % 9 ? t : rich(t) } : {}), site: `${i}.example.com` } }
		})
		const s = new MemorySource(fields, rows, { raw: true })
		for (const sorts of [[{ field: 'name', dir: 'asc' }], [{ field: 'name', dir: 'desc' }, { field: 'site', dir: 'asc' }]] as const) {
			const view = makeView(fields, { name: 'V', kind: 'table', sorts: [...sorts] })
			expect(runQuery(s, view).rows).toEqual(sortRows(s, s.rows, [...sorts]))
		}
	})
})
