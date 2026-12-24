// Rows added in one step go into the list together, and rows loaded again keep what they don't
// change. Each is checked against a plain list, and what listeners are told against going over every row.
import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import type { Field, RowChange, Value } from '../core/model'
import { runQuery } from '../core/query'
import { makeView } from '../core/view'
import { MemorySource, type MemoryRow } from './memory.svelte'

let seed = 5
const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'tags', name: 'Tags', type: 'multi', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] },
	{ id: 'label', name: 'Label', type: 'text', formula: '{Name} {N}' },
]
const row = (id: string): MemoryRow => ({ id, values: { name: `R${rnd(9)}`, ...(rnd(4) ? { n: rnd(5) } : {}), ...(rnd(2) ? { tags: rnd(2) ? ['a'] : ['a', 'b'] } : {}) } })
const copy = (r: MemoryRow): MemoryRow => structuredClone(r)

describe('MemorySource addRow in a step', () => {
	it.each([true, false])('puts each row where it’s asked to go, whether or not the rows are read between (raw %s)', (raw) => {
		for (let round = 0; round < 16; round++) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: rnd(12) }, (_, i) => row(`r${i}`)), { raw })
			const plain = [...s.rows]
			const seen: number[] = []
			const stop = $effect.root(() => {
				$effect(() => void seen.push(s.rows.length))
			})
			flushSync()
			s.transact('Add', () => {
				for (let k = 0; k < 30; k++) {
					const at = [undefined, 0, plain.length, rnd(plain.length + 1), rnd(plain.length + 1), -1, -100, 1000][rnd(8)]
					const id = s.addRow(at)
					plain.splice(at ?? plain.length, 0, id)
					if (rnd(6) === 0) expect(s.rows).toEqual(plain)
					if (rnd(6) === 0) s.write([{ row: plain[rnd(plain.length)], field: 'n', value: k }])
					if (rnd(9) === 0) expect(s.data.map((r) => r.id)).toEqual(plain)
					if (rnd(9) === 0) s.removeRows(plain.splice(rnd(plain.length), 1))
				}
			})
			flushSync()
			expect(s.rows).toEqual(plain)
			expect(seen.at(-1)).toBe(plain.length)
			expect(plain.every((id) => s.has(id))).toBe(true)
			const n = plain.length
			s.undo()
			expect(s.rows.every((id) => id.startsWith('r'))).toBe(true)
			s.redo()
			expect(s.rows).toEqual(plain)
			expect(s.rows).toHaveLength(n)
			stop()
		}
	})

	it('a step that fails leaves none of them', () => {
		const s = new MemorySource(FIELDS, [row('r0')])
		expect(() => s.transact('Add', () => { s.addRow(); s.addRow(0); throw new Error('no') })).toThrow('no')
		expect(s.rows).toEqual(['r0'])
	})
})

describe('MemorySource has', () => {
	it('wakes when the row comes or goes', () => {
		const s = new MemorySource(FIELDS, [row('a'), row('b')])
		const seen: boolean[] = []
		const stop = $effect.root(() => {
			$effect(() => void seen.push(s.has('a')))
		})
		flushSync()
		s.removeRows(['a'])
		flushSync()
		s.undo()
		flushSync()
		s.data = [row('b')]
		flushSync()
		stop()
		expect(seen).toEqual([true, false, true, false])
	})
})

describe('MemorySource load', () => {
	/** What listeners are told, by going over every row. */
	function told(before: MemoryRow[], after: MemoryRow[]) {
		const was = new Map(before.map((r) => [r.id, r]))
		const now = new Map(after.map((r) => [r.id, r]))
		const out: RowChange[] = []
		for (const r of before) if (!now.has(r.id)) out.push({ row: r.id, kind: 'remove', fields: [] })
		for (const r of after) if (!was.has(r.id)) out.push({ row: r.id, kind: 'add', fields: Object.keys(r.values) })
		for (const r of after) {
			const old = was.get(r.id)
			if (!old) continue
			const text = (x: MemoryRow, k: string) => (Object.hasOwn(x.values, k) ? JSON.stringify(x.values[k]) : 'none')
			const fields = [...new Set([...Object.keys(old.values), ...Object.keys(r.values)])].filter((k) => text(old, k) !== text(r, k))
			if (fields.length) out.push({ row: r.id, kind: 'update', fields })
		}
		const stay = (rows: MemoryRow[], other: Map<string, MemoryRow>) => rows.filter((r) => other.has(r.id)).map((r) => r.id)
		return { changes: out, order: JSON.stringify(stay(before, now)) !== JSON.stringify(stay(after, was)) }
	}

	it('says and shows what going over every row would, however little or much is new', () => {
		for (let round = 0; round < 10; round++) {
			const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: 5 + rnd(80) }, (_, i) => row(`r${i}`)))
			const events: { changes?: RowChange[]; order?: boolean }[] = []
			s.subscribe((c) => events.push(c))
			const view = makeView(s.fields, { sorts: [{ field: 'n', dir: 'asc' }, { field: 'name', dir: 'desc' }] })
			for (let k = 0; k < 15; k++) {
				const before = s.data.map(copy)
				const next = before.map(copy)
				for (let e = rnd(4); e > 0; e--) {
					const at = rnd(next.length + 1)
					const kind = rnd(6)
					if (kind === 0) next.splice(at, 0, row(`n${round}-${k}-${e}`))
					else if (at === next.length) continue
					else if (kind === 1) next.splice(at, 1)
					else if (kind === 2) next.splice(rnd(next.length), 0, ...next.splice(at, 1))
					else if (kind === 3) next[at].values.n = [null, 0, -0, 7][rnd(4)]
					else if (kind === 4) delete next[at].values.name
					else next[at] = row(next[at].id)
				}
				// Some given again as the source's own objects.
				const rows = rnd(3) ? next : next.map((r, i) => (rnd(2) && s.data[i]?.id === r.id && JSON.stringify(s.data[i]) === JSON.stringify(r) ? s.data[i] : r))
				events.length = 0
				if (rnd(2)) s.write([{ row: s.rows[0], field: 'n', value: k }])
				const from = s.data.map(copy)
				events.length = 0
				s.load(rows)
				const fresh = new MemorySource(structuredClone(FIELDS), rows.map(copy))
				const want = told(from, rows)
				expect(events).toHaveLength(1)
				expect(events[0].changes).toEqual(want.changes)
				expect(!!events[0].order).toBe(want.order)
				expect(s.rows).toEqual(fresh.rows)
				for (const f of FIELDS) expect(s.column(f.id)).toEqual(fresh.column(f.id))
				expect(runQuery(s, view).rows).toEqual(runQuery(fresh, view).rows)
				expect([s.past, s.future]).toEqual([[], []])
			}
		}
	})

	it('of the same rows leaves every column but one of lists as it was, and of one other changes only its value', () => {
		const rows = Array.from({ length: 1000 }, (_, i) => row(`r${i}`))
		const s = new MemorySource(FIELDS, rows)
		const before = FIELDS.map((f) => s.column(f.id))
		const ids = s.rows
		const same = rows.map(copy)
		s.load(same)
		expect(s.rows).toBe(ids)
		expect(FIELDS.filter((f, i) => s.column(f.id) !== before[i]).map((f) => f.id)).toEqual(['tags'])
		// The app's own lists are the ones in use: what it does to one later shows.
		const tags = s.column('tags')
		expect(same.every((r, i) => !r.values.tags || r.values.tags === tags[i])).toBe(true)
		const next = rows.map(copy)
		next[3].values.n = 99
		s.load(next)
		expect(s.column('n')[3]).toBe(99)
		expect(before[1][3]).not.toBe(99)
		expect(s.column('n').filter((v, i) => v !== before[1][i])).toHaveLength(1)
	})

	it('of a row changed in place and given again shows what it says now', () => {
		const rows = Array.from({ length: 200 }, (_, i) => row(`r${i}`))
		const s = new MemorySource(FIELDS, rows)
		void s.column('n')
		rows[3].values.n = 42
		;((rows[4].values.tags ??= []) as string[]).push('b')
		s.load(rows)
		expect(s.column('n')[3]).toBe(42)
		expect(s.cell('r3', 'n').value).toBe(42)
		// A new row around the same list, which was changed inside.
		void s.column('tags')
		const tags = rows[4].values.tags as Value[]
		tags.push('a')
		s.load(rows.map((r) => ({ id: r.id, values: { ...r.values } })))
		expect(s.column('tags')[4]).toEqual(tags)
	})
})

describe('an effect of an app’s that brings the source up to date', () => {
	const rows = () => Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, values: { name: `R${i}`, n: i } }))
	const calls: Record<string, (s: MemorySource) => void> = {
		refresh: (s) => s.refresh(rows().slice(1)),
		'put a value': (s) => s.put({ id: 'r3', values: { name: 'P' } }),
		'put a row': (s) => s.put({ id: 'new', values: { name: 'P' } }),
		drop: (s) => s.drop(['r2']),
		recalculate: (s) => s.recalculate(),
	}
	for (const [name, call] of Object.entries(calls))
		it(`runs once (${name}), and not for a row written after`, () => {
			const s = new MemorySource(structuredClone(FIELDS), rows())
			let ran = 0
			const stop = $effect.root(() => {
				$effect(() => {
					if (ran++ < 9) call(s)
				})
			})
			flushSync()
			expect(ran).toBe(1)
			s.write([{ row: 'r1', field: 'name', value: 'after' }])
			flushSync()
			expect(ran).toBe(1)
			stop()
		})
})
