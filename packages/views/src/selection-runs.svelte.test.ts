// A run of rows (select all, Shift, a drag) is kept as where it starts and ends in the view's order
// (selection.svelte.ts), not looked for row by row. The same rows, in the same order, as going over
// a plain list, whatever is clicked and however the rows change under it.
import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { MemorySource } from './sources/memory.svelte'
import { runQuery } from './core/query'
import { makeView } from './core/view'
import { Selection } from './selection.svelte'

let seed = 5
const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n)
const pick = <T>(of: readonly T[]): T => of[rnd(of.length)]
const COLS = ['name', 'n', 'kind']
const make = (n: number) =>
	new MemorySource(
		[{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'n', name: 'N', type: 'number' }, { id: 'kind', name: 'Kind', type: 'text' }],
		Array.from({ length: n }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, n: rnd(9), kind: pick(['a', 'b', 'c']) } })),
		{ raw: true },
	)

/** The same clicks, over lists alone. */
class Plain {
	rows: string[] = []
	at: string | null = null
	constructor(private order: () => string[]) {}
	span(a: string, b: string) {
		const o = this.order()
		const [i, j] = [o.indexOf(a), o.indexOf(b)]
		return i < 0 || j < 0 ? [b] : o.slice(Math.min(i, j), Math.max(i, j) + 1)
	}
	pick(id: string, mode: 'only' | 'toggle' | 'extend'): void {
		if (mode === 'extend' && this.at) {
			this.rows = this.span(this.at, id)
			return
		}
		this.rows = mode === 'toggle' ? (this.rows.includes(id) ? this.rows.filter((r) => r !== id) : [...this.rows, id]) : [id]
		this.at = id
	}
	sweep(to: string, base: string[]) {
		if (this.at) this.rows = [...new Set([...base, ...this.span(this.at, to)])]
	}
}

describe('selected rows', () => {
	it('are the ones going row by row gives, through clicks, edits, adds, deletes, moves and other orders', () => {
		for (let round = 0; round < 15; round++) {
			const s = make(40)
			const v = $state(makeView(s.fields, {}))
			const order = $derived(runQuery(s, v).rows)
			const sel = new Selection(() => order, () => COLS)
			const plain = new Plain(() => order)
			// The range of values, by row and column.
			let ends: [string, string, string, string] | null = null
			const row = () => (rnd(12) ? pick(order.length ? order : s.rows) : 'nobody')
			const steps: Record<string, () => void> = {
				click: () => { const id = row(); sel.pickRow(id); plain.pick(id, 'only'); ends = null },
				toggle: () => { const id = row(); sel.pickRow(id, 'toggle'); plain.pick(id, 'toggle'); ends = null },
				extend: () => { const id = row(); sel.pickRow(id, 'extend'); plain.pick(id, 'extend'); ends = null },
				sweep: () => { const [id, base] = [row(), rnd(2) ? [pick(s.rows), pick(s.rows)].filter((r, i, all) => all.indexOf(r) === i) : []]; sel.sweepRows(id, base); plain.sweep(id, base) },
				all: () => { sel.selectAllRows(); plain.rows = [...order]; ends = null },
				range: () => { const [a, b] = [row(), row()]; const [c, d] = [pick(COLS), pick(COLS)]; sel.pick({ row: a, field: c }); sel.pick({ row: b, field: d }, true); plain.rows = []; ends = [a, c, b, d] },
				write: () => s.write([{ row: pick(s.rows), field: pick(['n', 'kind']), value: rnd(2) ? rnd(9) : 'b' }]),
				add: () => void s.addRow(rnd(s.rows.length + 1)),
				remove: () => s.rows.length > 5 && s.removeRows([pick(s.rows), pick(s.rows)]),
				move: () => s.moveRows([pick(s.rows), pick(s.rows)], rnd(s.rows.length - 2)),
				undo: () => s.undo(),
				sort: () => (v.sorts = rnd(3) ? [{ field: 'n', dir: pick(['asc', 'desc'] as const) }] : []),
				filter: () => (v.filters = rnd(3) ? [{ id: 'f', field: 'n', op: '<', value: rnd(9) }] : []),
			}
			for (let k = 0; k < 60; k++) {
				const step = pick(Object.keys(steps))
				steps[step]()
				flushSync()
				const why = `${round}/${k} ${step}`
				expect(sel.rows, why).toEqual(plain.rows)
				expect(sel.count).toBe(plain.rows.length)
				expect(sel.among(order), why).toEqual(order.filter((r) => plain.rows.includes(r)))
				expect(s.rows.filter(sel.isRow), why).toEqual(s.rows.filter((r) => plain.rows.includes(r)))
				expect(sel.isRow('nobody')).toBe(plain.rows.includes('nobody'))
				const id = row()
				expect(sel.placeOf(id), why).toBe(order.indexOf(id))
				const at = ends && [order.indexOf(ends[0]), COLS.indexOf(ends[1]), order.indexOf(ends[2]), COLS.indexOf(ends[3])]
				const rect = at && !at.includes(-1) ? { r0: Math.min(at[0], at[2]), r1: Math.max(at[0], at[2]), c0: Math.min(at[1], at[3]), c1: Math.max(at[1], at[3]) } : null
				expect(sel.rect, why).toEqual(rect)
			}
		}
	})

	it('hand back the same rectangle until it moves', () => {
		const s = make(20)
		const order = $derived(runQuery(s, makeView(s.fields, {})).rows)
		const sel = new Selection(() => order, () => COLS)
		sel.pick({ row: 'r5', field: 'n' })
		sel.pick({ row: 'r7', field: 'kind' }, true)
		const was = sel.rect
		s.write([{ row: 'r6', field: 'n', value: 99 }])
		expect(sel.rect).toBe(was)
		s.removeRows(['r0'])
		expect(sel.rect).toEqual({ r0: 4, r1: 6, c0: 1, c1: 2 })
	})
})
