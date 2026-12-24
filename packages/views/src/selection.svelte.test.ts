import { describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import { MemorySource } from './sources/memory.svelte'
import { ViewModel } from './view-model.svelte'
import { makeView } from './core/view'
import type { Field } from './core/model'

// ViewHost's selection() (the view model's `selection`), for the app's own actions.
const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
]
function make() {
	const s = new MemorySource(
		structuredClone(FIELDS),
		['a', 'b', 'c', 'd'].map((id, i) => ({ id, values: { name: id.toUpperCase(), n: i } })),
	)
	// The view is state, as ViewHost's is (the app's views are): a new sort reorders the rows.
	const view = $state(makeView(s.fields))
	return new ViewModel(s, view)
}

describe('ViewHost selection()', () => {
	it('is empty with nothing selected or open', () => {
		const vm = make()
		expect(vm.selection).toEqual({ rows: [], cursor: null, targets: [] })
	})

	it('acts on the open row when nothing is selected', () => {
		const vm = make()
		vm.open('b')
		expect(vm.selection).toEqual({ rows: [], cursor: 'b', targets: ['b'] })
	})

	it("lists selected rows in the view's order, the cursor on the anchor", () => {
		const vm = make()
		vm.open('a')
		vm.sel.pickRow('c')
		vm.sel.pickRow('b', 'toggle')
		expect(vm.selection).toEqual({ rows: ['b', 'c'], cursor: 'b', targets: ['b', 'c'] })
		vm.sel.pickRow('d', 'extend')
		expect(vm.selection.rows).toEqual(['b', 'c', 'd'])
	})

	it("follows the view's order when it's sorted", () => {
		const vm = make()
		vm.sel.selectAllRows()
		vm.view.sorts = [{ field: 'n', dir: 'desc' }]
		expect(vm.selection.rows).toEqual(['d', 'c', 'b', 'a'])
	})

	it("takes a table's selected values by their rows, the cursor on the focused value", () => {
		const vm = make()
		vm.sel.pick({ row: 'b', field: 'name' })
		expect(vm.selection).toEqual({ rows: [], cursor: 'b', targets: ['b'] })
		vm.sel.pick({ row: 'd', field: 'n' }, true)
		expect(vm.selection).toEqual({ rows: [], cursor: 'd', targets: ['b', 'c', 'd'] })
	})

	it('lets go of rows that leave the view', () => {
		const vm = make()
		vm.sel.pickRow('a')
		vm.sel.pickRow('c', 'toggle')
		vm.source.removeRows!(['c'])
		vm.sync()
		expect(vm.selection.rows).toEqual(['a'])
	})

	it('lets go of rows that leave the view from a large selection', () => {
		const ids = Array.from({ length: 20 }, (_, i) => `r${i}`)
		const s = new MemorySource(structuredClone(FIELDS), ids.map((id, i) => ({ id, values: { name: id, n: i } })))
		const view = $state(makeView(s.fields))
		const vm = new ViewModel(s, view)
		vm.sel.selectAllRows()
		s.removeRows!(['r1', 'r7'])
		vm.sync()
		expect(vm.selection.rows).toEqual(ids.filter((id) => id !== 'r1' && id !== 'r7'))
	})
})

// Select all over a big list: `isRow` is asked for every row a layout draws and the bulk bar counts
// (it filters the view's rows by it), so it answers from a set, not a search of the selected rows
// (at 10,000 rows that search made select all take five seconds in the catalog's #/perf).
describe('Selection.isRow', () => {
	it('follows the selection as it changes', () => {
		const vm = make()
		vm.sel.pickRow('b')
		expect(['a', 'b', 'c', 'd'].map(vm.sel.isRow)).toEqual([false, true, false, false])
		vm.sel.pickRow('d', 'toggle')
		expect(['a', 'b', 'c', 'd'].map(vm.sel.isRow)).toEqual([false, true, false, true])
		vm.sel.selectAllRows()
		expect(['a', 'b', 'c', 'd'].every(vm.sel.isRow)).toBe(true)
		vm.sel.clear()
		expect(['a', 'b', 'c', 'd'].some(vm.sel.isRow)).toBe(false)
	})

	it('isn’t asked again as the arrows go from value to value, and clearing in an effect runs it once', () => {
		const vm = make()
		let asked = 0
		let cleared = 0
		const stop = $effect.root(() => {
			$effect(() => void (vm.sel.isRow('a'), asked++))
			$effect(() => {
				vm.sel.clear()
				cleared++
			})
		})
		flushSync()
		asked = 0
		vm.sel.pick({ row: 'a', field: 'name' })
		flushSync()
		vm.sel.move(1, 0)
		flushSync()
		expect(vm.sel.focus?.row).not.toBe('a')
		expect(asked).toBe(0)
		vm.sel.pickRow('b')
		flushSync()
		expect(asked).toBe(1)
		expect(cleared).toBe(1)
		expect(vm.sel.rows).toEqual(['b'])
		stop()
	})

	it('answers for every row of a large selection in linear time', () => {
		const n = 20_000
		const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: n }, (_, i) => ({ id: `r${i}`, values: { name: `R${i}`, n: i } })))
		const view = $state(makeView(s.fields))
		const vm = new ViewModel(s, view)
		const cleanup = $effect.root(() => {
			vm.sel.selectAllRows()
			const t = performance.now()
			expect(vm.rows.filter(vm.sel.isRow).length).toBe(n)
			// A search per row was n² proxied reads (minutes here); a set is a few milliseconds.
			expect(performance.now() - t).toBeLessThan(1000)
		})
		cleanup()
	})
})
