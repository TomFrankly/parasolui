// An app's own source that works some values out by overriding `cell` and `column` (the guide's way):
// everything the views work out goes by what it says, not by what the source under it stores.
import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { MemorySource } from './memory.svelte'
import { runQuery } from '../core/query'
import { summarize, summaryValue } from '../core/summary'
import { makeView, type CellData, type DataSource, type Field, type ViewConfig, type Value } from '../core'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'typed', name: 'Typed', type: 'number' },
	{ id: 'total', name: 'Total', type: 'number' },
]
const rows = () => Array.from({ length: 6 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, typed: i } }))

/** Totals kept outside the rows, as an app's rollup is. */
function own(how: 'class' | 'object' | 'wrapped') {
	let totals = $state.raw<Record<string, number>>({ r0: 5, r1: 1, r2: 4, r3: 2, r4: 3, r5: 0 })
	const total = (row: string): CellData => ({ value: totals[row] ?? null, origin: 'typed' })
	const set = (next: Record<string, number>) => {
		totals = { ...totals, ...next }
		flushSync()
	}
	const all = (ids: readonly string[]): Value[] => ids.map((r) => totals[r] ?? null)
	if (how === 'class') {
		class Totals extends MemorySource {
			override cell(row: string, field: string) { return field === 'total' ? total(row) : super.cell(row, field) }
			override column(field: string) { return field === 'total' ? all(this.rows) : super.column(field) }
		}
		return { source: new Totals(FIELDS, rows()) as DataSource, set }
	}
	const base = new MemorySource(FIELDS, rows())
	const cell = base.cell.bind(base)
	const column = base.column.bind(base)
	const over: Pick<MemorySource, 'cell' | 'column'> = {
		cell: (row, field) => (field === 'total' ? total(row) : cell(row, field)),
		column: (field) => (field === 'total' ? all(base.rows) : column(field)),
	}
	if (how === 'object') return { source: Object.assign(base, over) as DataSource, set }
	const source = new Proxy(base, {
		get(of, key) {
			if (key === 'cell' || key === 'column') return over[key]
			const v = Reflect.get(of, key, of)
			return typeof v === 'function' ? v.bind(of) : v
		},
	})
	return { source: source as DataSource, set }
}

describe.each(['class', 'object', 'wrapped'] as const)('values an app works out in its own source (%s)', (how) => {
	const view = (more: Partial<ViewConfig>) => ({ ...makeView(FIELDS, { id: 'v' }), ...more })
	const total = FIELDS[2]

	it('are what a summary counts, and what it counts once they change', () => {
		const { source, set } = own(how)
		const of = (rows: string[]) => ['sum', 'avg', 'min', 'max', 'filled', 'unique'].map((k) => summarize(source, rows, total, k))
		expect(of(source.rows)).toEqual(['15', '2.5', '0', '5', '6', '6'])
		expect(summaryValue(source, source.rows, total, 'sum')).toBe(15)
		// Some of the rows, as a filtered view has them.
		const some = runQuery(source, view({ filters: [{ id: 'f', field: 'typed', op: '>', value: 2 }] })).rows
		expect(some).toEqual(['r3', 'r4', 'r5'])
		expect(of(some).slice(0, 2)).toEqual(['5', '1.67'])
		set({ r3: 100 })
		expect(of(source.rows)[0]).toBe('113')
		expect(of(some)[0]).toBe('103')
		// What it leaves to the source is as ever.
		expect(summarize(source, source.rows, FIELDS[1], 'sum')).toBe('15')
	})

	it('are what a view sorts, filters and searches by, and again once they change', () => {
		const { source, set } = own(how)
		const sorted = view({ sorts: [{ field: 'total', dir: 'asc' }] })
		const filtered = view({ filters: [{ id: 'f', field: 'total', op: '>', value: 3 }] })
		const searched = view({ search: '100' })
		const all = () => [sorted, filtered, searched].map((v) => runQuery(source, v).rows.join(' '))
		const before = ['r5 r1 r3 r4 r2 r0', 'r0 r2', '']
		expect(all()).toEqual(before)
		expect(all()).toEqual(before)
		set({ r3: 100 })
		expect(all()).toEqual(['r5 r1 r4 r2 r0 r3', 'r0 r2 r3', 'r3'])
	})
})

it('a search typed further after values worked out elsewhere change has the rows they are in now', () => {
	const other = new MemorySource(FIELDS, rows())
	class Own extends MemorySource {
		override cell(row: string, field: string) { return field === 'total' ? other.cell(row, 'typed') : super.cell(row, field) }
		override column(field: string) { return field === 'total' ? other.column('typed') : super.column(field) }
	}
	const source = new Own(FIELDS, rows())
	const typing = (search: string) => runQuery(source, { ...makeView(FIELDS, { id: 'v' }), filters: [{ id: 'f', field: 'total', op: '>', value: 3 }], search }).rows
	expect(typing('ro')).toEqual(['r4', 'r5'])
	other.write([{ row: 'r1', field: 'typed', value: 50 }])
	expect(typing('row')).toEqual(['r1', 'r4', 'r5'])
})

it('a source with its own order of rows has each row’s own value counted', () => {
	const source = new MemorySource(FIELDS, rows())
	const turned = new MemorySource(FIELDS, rows().reverse()).rows
	Object.defineProperties(source, { rows: { get: () => turned }, column: { value: (field: string) => turned.map((r) => source.cell(r, field).value) } })
	const last = runQuery(source, { ...makeView(FIELDS, { id: 'v' }), filters: [{ id: 'f', field: 'typed', op: '>', value: 3 }] }).rows
	expect(last).toEqual(['r5', 'r4'])
	expect(summarize(source, last, FIELDS[1], 'sum')).toBe('9')
})
