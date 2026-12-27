import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { MemorySource, type MemoryRow } from './memory.svelte'
import type { Field } from '../core/model'
import { makeView } from '../core/view'
import { ViewModel } from '../view-model.svelte'

const fields: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'twice', name: 'Twice', type: 'text', formula: '{Name}{Name}' },
]
const given = (): MemoryRow[] => ['a', 'b', 'c', 'd'].map((id, i) => ({ id, values: { name: id.toUpperCase(), n: i } }))
const make = (rows = given()) => new MemorySource(structuredClone(fields), rows, { raw: true })
const n = (s: MemorySource, row: string) => s.cell(row, 'n').value

/** Counts how often each row's `n` is read again, as a table's cells would. */
function watch(s: MemorySource) {
	const runs: Record<string, number> = {}
	const stop = $effect.root(() => {
		for (const id of ['a', 'b', 'c', 'd'])
			$effect(() => {
				void s.cell(id, 'n')
				runs[id] = (runs[id] ?? 0) + 1
			})
	})
	flushSync()
	return { runs, stop }
}

// A raw source keeps the given rows as plain objects, never proxies them, and never writes to them.
describe('MemorySource raw rows', () => {
	it('is raw unless asked for deep state', () => {
		expect(new MemorySource(fields, given()).raw).toBe(true)
		expect(new MemorySource(fields, given(), { raw: false }).raw).toBe(false)
		expect(make().raw).toBe(true)
	})

	it('keeps the given rows as they are and never writes to them', () => {
		const rows = given()
		const s = make(rows)
		expect(s.data[0]).toBe(rows[0])
		s.write([{ row: 'a', field: 'n', value: 10 }])
		s.writeText([{ row: 'b', field: 'name', text: '' }])
		s.removeField('n')
		expect(rows[0].values).toEqual({ name: 'A', n: 0 })
		expect(rows[1].values).toEqual({ name: 'B', n: 1 })
		expect(s.cell('b', 'name').origin).toBe('none')
	})

	it('reads, edits and works out formulas as deep state does', () => {
		const s = make()
		expect(s.cell('a', 'twice').value).toBe('AA')
		s.write([{ row: 'a', field: 'name', value: 'X' }])
		expect(s.cell('a', 'twice').value).toBe('XX')
		expect(s.cell('a', 'twice').origin).toBe('formula')
	})

	it('redraws only the row a change touched', () => {
		const s = make()
		const { runs, stop } = watch(s)
		s.write([{ row: 'b', field: 'n', value: 42 }])
		flushSync()
		expect(runs).toEqual({ a: 1, b: 2, c: 1, d: 1 })
		s.moveRows(['a'], 3)
		flushSync()
		expect(runs).toEqual({ a: 1, b: 2, c: 1, d: 1 })
		s.undo()
		flushSync()
		expect(runs).toEqual({ a: 1, b: 2, c: 1, d: 1 })
		s.undo()
		flushSync()
		expect(runs.b).toBe(3)
		expect(n(s, 'b')).toBe(1)
		stop()
	})

	it('new rows from outside redraw every value', () => {
		const s = make()
		const { runs, stop } = watch(s)
		s.load(given().map((r) => ({ ...r, values: { ...r.values, n: 5 } })))
		flushSync()
		expect(runs).toEqual({ a: 2, b: 2, c: 2, d: 2 })
		expect(n(s, 'c')).toBe(5)
		stop()
	})

	it('a value written and written back in one step ends where it started', () => {
		const s = make()
		s.transact('Twice', () => {
			s.write([{ row: 'a', field: 'n', value: 7 }])
			expect(n(s, 'a')).toBe(7)
			s.write([{ row: 'a', field: 'n', value: 0 }])
		})
		expect(n(s, 'a')).toBe(0)
	})

	it('undoes and redoes edits, adds, deletes and moves', () => {
		const s = make()
		s.write([{ row: 'a', field: 'n', value: 10 }], 'Edit N')
		const id = s.addRow(1)
		s.write([{ row: id, field: 'name', value: 'New' }], 'Edit Name')
		s.removeRows(['c'])
		s.moveRows(['d'], 0)
		expect(s.rows).toEqual(['d', 'a', id, 'b'])
		s.undo()
		s.undo()
		expect(s.rows).toEqual(['a', id, 'b', 'c', 'd'])
		s.undo()
		expect(s.cell(id, 'name').origin).toBe('none')
		s.undo()
		s.undo()
		expect(s.rows).toEqual(['a', 'b', 'c', 'd'])
		expect(n(s, 'a')).toBe(0)
		for (let i = 0; i < 5; i++) s.redo()
		expect(s.rows).toEqual(['d', 'a', id, 'b'])
		expect(n(s, 'a')).toBe(10)
		expect(s.cell(id, 'name').value).toBe('New')
	})

	it('tells listeners which values changed', () => {
		const s = make()
		const seen: unknown[] = []
		s.subscribe((c) => seen.push(c.changes))
		s.write([{ row: 'a', field: 'n', value: 0 }])
		s.write([{ row: 'a', field: 'n', value: 3 }])
		expect(seen.at(-1)).toEqual([{ row: 'a', kind: 'update', fields: ['n'] }])
	})
})

// A value's read once looked its row up in a $derived map read
// under untrack, which was worked out again on every read, so a sort or filter cost rows × rows.
describe('MemorySource reads at scale', () => {
	/** How many times a row's id is read while `size` rows are sorted by a value: finding a row by its id is what can go over every row again. */
	const idReads = (size: number, raw: boolean) => {
		let reads = 0
		const rows = Array.from({ length: size }, (_, i) => ({ get id() { return reads++, 'r' + i }, values: { n: (i * 7919) % 1000 } }))
		const s = new MemorySource([{ id: 'n', name: 'N', type: 'number' }], rows, { raw })
		let sorted: string[] = []
		const stop = $effect.root(() => {
			const order = $derived([...s.rows].sort((a, b) => (s.cell(a, 'n').value as number) - (s.cell(b, 'n').value as number)))
			$effect(() => void (sorted = order))
		})
		flushSync()
		stop()
		expect(sorted.length).toBe(size)
		return reads
	}
	for (const raw of [false, true])
		it(`grows with the rows, not their square (${raw ? 'raw' : 'deep'})`, () => {
			const small = idReads(200, raw)
			const big = idReads(800, raw)
			// Reads were seen at all, or the count would say nothing.
			expect(small).toBeGreaterThanOrEqual(200)
			// Four times the rows is 4 to 5 times the reads (a sort compares a little more per row); rows × rows is 16 times or more.
			expect(big / small, `${small} reads for 200 rows, ${big} for 800`).toBeLessThan(6)
		})
})

// Rows are named in the order a view shows them, or the order they were clicked in, not the source's.
describe('MemorySource rows named in another order than their own', () => {
	const seven = () => make(Array.from({ length: 7 }, (_, i) => ({ id: `r${i}`, values: { name: `R${i}`, n: i } })))
	const left = ['r0', 'r2', 'r3', 'r4', 'r6']
	const all = ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6']

	it('are the ones deleted, moved, dropped and restored', () => {
		const s = seven()
		s.removeRows(['r5', 'r1'])
		expect(s.rows).toEqual(left)
		expect(s.trashed().map((t) => t.id).sort()).toEqual(['r1', 'r5'])
		s.restoreRows(['r5', 'r1'])
		expect(s.rows).toEqual(all)
		s.moveRows(['r5', 'r1'], 0)
		expect(s.rows).toEqual(['r1', 'r5', ...left])
		s.undo()
		expect(s.rows).toEqual(all)
		s.drop(['r5', 'r1'])
		expect(s.rows).toEqual(left)
	})

	it('are the ones deleted from a view sorted the other way', () => {
		const s = seven()
		const vm = new ViewModel(s, makeView(s.fields, { sorts: [{ field: 'n', dir: 'desc' }] }))
		expect(vm.order).toEqual([...all].reverse())
		vm.sel.pickRow('r5')
		vm.sel.pickRow('r3', 'extend')
		vm.sel.pickRow('r1', 'toggle')
		vm.removeRows(vm.sel.rows)
		expect(s.rows).toEqual(['r0', 'r2', 'r6'])
	})
})

describe('undo steps an app kept as JSON', () => {
	it('go back as they were', () => {
		const s = make()
		s.write([{ row: 'a', field: 'n', value: 10 }])
		s.moveRows(['d'], 0)
		s.removeRows(['b'])
		const past = JSON.parse(JSON.stringify(s.past)) as typeof s.past
		const again = make(s.data.map((r) => ({ id: r.id, values: { ...r.values } })))
		again.past = past
		const seen = () => again.data.map((r) => `${r.id}${r.values.n}`).join(' ')
		again.undo()
		expect(seen()).toBe('d3 a10 b1 c2')
		again.undo()
		expect(seen()).toBe('a10 b1 c2 d3')
		again.undo()
		expect(seen()).toBe('a0 b1 c2 d3')
	})
})
