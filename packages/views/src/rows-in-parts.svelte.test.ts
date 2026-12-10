// A source filled in parts (DataSource `loading`, MemorySource `put` at the end): each part is
// added to what's kept for the rows before (ids, each id's place, each column and its distinct
// values) rather than all of it made again, and every answer is the one the same rows loaded at
// once would give. A view draws a stand-in for each row still to come.
import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { MemorySource } from './sources/memory.svelte'
import { ViewModel } from './view-model.svelte'
import { FIELDS, makeRows } from './bench/fixture'
import { addFilter, groupBy, makeView, sortBy, type ViewConfig } from './core/view'
import { runQuery, placeOf } from './core/query'
import { dictOf, grown, grownFrom, positionsOf } from './core/columns'
import { isPendingRow, pendingRowId } from './core/paged'
import { isFilling, rowsToCome } from './core/model'

const ROWS = makeRows(1200)
const PART = 250
const field = (id: string) => FIELDS.find((f) => f.id === id)!

const views: [string, () => ViewConfig][] = [
	['no arrangement', () => makeView(FIELDS)],
	['sorted by a date', () => {
		const v = makeView(FIELDS)
		sortBy(v, 'seen', 'desc')
		return v
	}],
	['sorted by a multi-choice, then a number', () => {
		const v = makeView(FIELDS)
		sortBy(v, 'type', 'asc')
		sortBy(v, 's0', 'desc', true)
		return v
	}],
	['filtered', () => {
		const v = makeView(FIELDS)
		addFilter(v, field('caught')).value = true
		return v
	}],
	['searched', () => makeView(FIELDS, { search: 'mon 11' })],
	['grouped', () => {
		const v = makeView(FIELDS)
		groupBy(v, field('gen'))
		return v
	}],
]

describe('rows in parts', () => {
	for (const [what, make] of views)
		it(`answers as the same rows loaded at once would: ${what}`, () => {
			const parts = new MemorySource(FIELDS)
			parts.loading = true
			parts.total = ROWS.length
			const view = make()
			for (let n = PART; n <= ROWS.length; n += PART) {
				parts.put(ROWS.slice(n - PART, n))
				const got = runQuery(parts, view)
				const want = runQuery(new MemorySource(FIELDS, ROWS.slice(0, n)), view)
				expect(got.rows, `${n} rows`).toEqual(want.rows)
				expect(got.groups?.map((g) => [g.key, g.rows]), `${n} rows`).toEqual(want.groups?.map((g) => [g.key, g.rows]))
				expect(parts.column('seen')).toEqual(ROWS.slice(0, n).map((r) => r.values.seen))
			}
		})

	it("adds each part to the rows' ids, and the source's index of them, rather than making them again", () => {
		const s = new MemorySource(FIELDS)
		s.put(ROWS.slice(0, PART))
		const before = s.rows
		const at = positionsOf(before)
		s.put(ROWS.slice(PART, 2 * PART))
		expect(grownFrom(s.rows)).toBe(before)
		expect(positionsOf(s.rows)).toBe(at)
		expect(at.get(`p${PART + 1}`)).toBe(PART)
		expect(s.cell(`p${PART + 1}`, 'no').value).toBe(PART + 1)
	})

	it("adds a grown column's new values to its distinct values, keeping each one's slot", () => {
		const a = ['x', 'y', 'x']
		const da = dictOf(a)
		const b = grown(a, [...a, 'z', 'y'])
		const db = dictOf(b)
		expect(db.distinct.slice(0, da.distinct.length)).toEqual(da.distinct)
		expect([...db.slot].map((s) => db.distinct[s])).toEqual(b)
	})

	it('finds a sorted row by id as indexOf would', () => {
		const s = new MemorySource(FIELDS, ROWS.slice(0, 300))
		const v = makeView(FIELDS)
		sortBy(v, 'seen', 'asc')
		const rows = runQuery(s, v).rows
		const place = placeOf(rows)
		for (const id of ['p1', 'p150', 'p300', 'nope']) expect(place(id)).toBe(rows.indexOf(id))
	})

	it('draws a stand-in for each row to come, counted in the order and select all', () => {
		const s = new MemorySource(FIELDS)
		s.loading = true
		s.total = 1000
		s.put(ROWS.slice(0, 100))
		expect(isFilling(s)).toBe(true)
		expect(rowsToCome(s)).toBe(900)
		const vm = new ViewModel(s, makeView(FIELDS))
		expect(vm.filling).toBe(true)
		expect(vm.positional).toBe(true)
		expect(vm.order.length).toBe(1000)
		expect(vm.order.at(99)).toBe('p100')
		expect(vm.order.at(100)).toBe(pendingRowId(100))
		expect(vm.isPending(vm.order.at(500))).toBe(true)
		expect(vm.order.indexOf(pendingRowId(500))).toBe(500)
		vm.sel.selectAllRows()
		expect(vm.sel.count).toBe(1000)
		expect(vm.sel.isRow('p5')).toBe(true)
		expect(vm.sel.isRow(pendingRowId(500))).toBe(false)
		s.put(ROWS.slice(100, 1000))
		s.loading = false
		flushSync()
		expect(vm.filling).toBe(false)
		expect(vm.order.length).toBe(1000)
		expect(isPendingRow(vm.order.at(999))).toBe(false)
	})

	it("draws no stand-ins under a filter, which can't say how many of the rows to come it lets in", () => {
		const s = new MemorySource(FIELDS)
		s.loading = true
		s.total = 1000
		s.put(ROWS.slice(0, 100))
		const v = makeView(FIELDS)
		addFilter(v, field('caught')).value = true
		const vm = new ViewModel(s, v)
		expect(vm.order.length).toBe(vm.rows.length)
		expect(vm.filling).toBe(true)
	})
})
