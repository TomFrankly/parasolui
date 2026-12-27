// An app should give the source new rows, not change its list in place. Some do: they sort the list they
// gave, or take a row out, and go on, or give the same list again. Whatever the source worked out from
// the list before, a row must never show, take or lose another row's values for it.
import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import type { Field } from '../core/model'
import { runQuery } from '../core/query'
import { makeView } from '../core/view'
import { MemorySource, type MemoryRow } from './memory.svelte'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'twice', name: 'Twice', type: 'text', formula: '{Name}{N}' },
]
const row = (id: string, n: number): MemoryRow => ({ id, values: { name: id.toUpperCase(), n } })
const five = () => ['c', 'a', 'e', 'b', 'd'].map((id, i) => row(id, i))
const byName = (a: MemoryRow, b: MemoryRow) => (a.id < b.id ? -1 : 1)
const make = (rows: MemoryRow[]) => new MemorySource(structuredClone(FIELDS), rows)
/** Everything read once, as a table of it would, so all that can be kept is. */
const draw = (s: MemorySource) => [s.rows, ...s.rows.map((id) => s.cell(id, 'n').value), s.column('n'), s.column('twice'), runQuery(s, makeView(s.fields, { sorts: [{ field: 'n', dir: 'desc' }] })).rows]
const values = (s: MemorySource) => Object.fromEntries(s.data.map((r) => [r.id, `${r.values.name}${r.values.n}`]))
/** Each row reads as its own, by every way there is to read one. */
const sound = (s: MemorySource, why = '') => {
	const is = Object.fromEntries(s.data.map((r) => [r.id, r.values.n]))
	expect(s.rows, why).toEqual(s.data.map((r) => r.id))
	for (const id of s.rows) expect(s.cell(id, 'n').value, `${why} ${id}`).toBe(is[id])
	expect(s.column('n'), why).toEqual(s.data.map((r) => r.values.n))
	expect(s.column('twice'), why).toEqual(s.data.map((r) => `${r.values.name ?? ''}${r.values.n}`))
}

describe('rows changed in place', () => {
	describe.each(['a plain list', 'Svelte state'])('%s', (kind) => {
		const list = () => {
			const rows = $state(five())
			return kind === 'Svelte state' ? rows : five()
		}
		it('sorted: a row still reads, takes and loses its own values', () => {
			const rows = list()
			const s = make(rows)
			draw(s)
			rows.sort(byName)
			for (const [id, n] of [['a', 1], ['b', 3], ['c', 0], ['d', 4], ['e', 2]] as const) expect(s.cell(id, 'n').value, id).toBe(n)
			s.write([{ row: 'a', field: 'n', value: 10 }])
			expect(values(s)).toEqual({ a: 'A10', b: 'B3', c: 'C0', d: 'D4', e: 'E2' })
			sound(s, 'written')
			s.removeRows(['e'])
			expect(s.rows).toEqual(['a', 'b', 'c', 'd'])
			sound(s, 'deleted')
			s.undo()
			sound(s, 'undone')
			expect(values(s)).toEqual({ a: 'A10', b: 'B3', c: 'C0', d: 'D4', e: 'E2' })
			s.undo()
			expect(values(s)).toEqual({ a: 'A1', b: 'B3', c: 'C0', d: 'D4', e: 'E2' })
		})
		it.each(['load', 'load a copy', 'refresh', 'refresh a copy', 'data', 'data, a copy'])('sorted and given again (%s): an edit is the row’s own', (again) => {
			const s = make(list())
			draw(s)
			s.write([{ row: 'd', field: 'n', value: 9 }])
			s.undo()
			draw(s)
			const now = s.data
			now.sort(byName)
			const give = again.includes('copy') ? [...now] : now
			if (again.startsWith('load')) s.load(give)
			else if (again.startsWith('refresh')) s.refresh(give)
			else s.data = give
			expect(s.rows).toEqual(['a', 'b', 'c', 'd', 'e'])
			sound(s, 'given')
			s.write([{ row: 'b', field: 'n', value: 30 }])
			expect(values(s)).toEqual({ a: 'A1', b: 'B30', c: 'C0', d: 'D4', e: 'E2' })
			s.undo()
			expect(values(s)).toEqual({ a: 'A1', b: 'B3', c: 'C0', d: 'D4', e: 'E2' })
			sound(s, 'undone')
		})
		it('a row taken out or put in: the next step is about the rows there', () => {
			const rows = list()
			const s = make(rows)
			draw(s)
			rows.splice(1, 1)
			s.removeRows(['b'])
			expect(s.rows).toEqual(['c', 'e', 'd'])
			sound(s, 'taken out')
			s.data.unshift(row('z', 26))
			s.write([{ row: 'd', field: 'n', value: 40 }])
			expect(values(s)).toEqual({ z: 'Z26', c: 'C0', e: 'E2', d: 'D40' })
			sound(s, 'put in')
			s.data.shift()
			s.moveRows(['d'], 0)
			expect(s.rows).toEqual(['d', 'c', 'e'])
			sound(s, 'moved')
		})
	})

	it('ends as a source just made of those rows does, whatever is done next', () => {
		let seed = 11
		const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n)
		for (let round = 0; round < 150; round++) {
			const state = $state(Array.from({ length: 12 }, (_, i) => row(`r${i}`, i)))
			const s = make(round % 3 ? state.map((r) => row(r.id, r.values.n as number)) : state)
			for (let k = 0; k < 8; k++) {
				draw(s)
				const rows = s.data
				const at = rnd(rows.length)
				const inPlace: Record<string, () => unknown> = {
					sort: () => rows.sort((a, b) => (((a.values.n as number) * 7) % 5) - (((b.values.n as number) * 7) % 5)),
					reverse: () => rows.reverse(),
					out: () => rows.length > 4 && rows.splice(at, 1),
					in: () => rows.splice(at, 0, row(`x${round}-${k}`, k)),
					swap: () => ([rows[0], rows[at]] = [rows[at], rows[0]]),
					another: () => rows.splice(at, 1, row(`y${round}-${k}`, k)),
					nothing: () => {},
				}
				const how = Object.keys(inPlace)[rnd(7)]
				inPlace[how]()
				const fresh = make(s.data.map((r) => ({ id: r.id, values: { ...r.values } })))
				const [id, other] = [s.data[rnd(s.data.length)].id, s.data[rnd(s.data.length)].id]
				const to = rnd(s.data.length)
				const acts: ((s: MemorySource) => unknown)[] = [
					(s) => s.write([{ row: id, field: 'n', value: 100 + k }]),
					(s) => s.removeRows([id]),
					(s) => s.drop([id]),
					(s) => s.moveRows([id, other], to),
					(s) => s.put([{ id, values: { n: 200 + k } }, { id: `p${round}-${k}`, values: { name: 'P', n: 1 } }]),
					(s) => s.load([...s.data].reverse()),
					(s) => s.refresh(s.data.map((r) => (r.id === id ? row(id, 300 + k) : r))),
					(s) => s.transact('Two', () => (s.write([{ row: id, field: 'n', value: 5 }]), s.moveRows([other], 0))),
				]
				const n = rnd(acts.length)
				acts[n](s)
				acts[n](fresh)
				const why = `${round}/${k}: ${how}, then ${n}`
				expect(s.rows, why).toEqual(fresh.rows)
				expect(values(s), why).toEqual(values(fresh))
				sound(s, why)
				if (!fresh.canUndo || !rnd(2)) continue
				s.undo()
				fresh.undo()
				expect(values(s), `${why}, undone`).toEqual(values(fresh))
				expect(s.rows, `${why}, undone`).toEqual(fresh.rows)
			}
		}
	})

	it('draws the rows anew at the step after', () => {
		const rows = five()
		const s = make(rows)
		let drawn: unknown
		const stop = $effect.root(() => {
			$effect(() => void (drawn = [s.rows, s.column('n')]))
		})
		flushSync()
		rows.sort(byName)
		s.write([{ row: 'a', field: 'n', value: 10 }])
		flushSync()
		expect(drawn).toEqual([['a', 'b', 'c', 'd', 'e'], [10, 3, 0, 4, 2]])
		stop()
	})
})
