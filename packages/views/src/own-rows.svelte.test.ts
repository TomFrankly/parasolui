/**
 * An app's own source may keep one list of rows and change it in place, as Svelte state. What the
 * views keep about a list (each row's place) goes by the list as it was when it was read, so after
 * any change the selection, the arrows and the edits are on the rows they say.
 */
import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import type { DataSource, Field, Value } from './core/model'
import { placeInGroup } from './core/group-places'
import { placeOf } from './core/query'
import { makeView, type ViewConfig } from './core/view'
import { pickedInOrder, stepItem } from './parts/items'
import { ViewModel } from './view-model.svelte'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'kind', name: 'Kind', type: 'choice', options: ['a', 'b', 'c'].map((id) => ({ id, label: id })) },
	{ id: 'tags', name: 'Tags', type: 'multi', options: ['x', 'y'].map((id) => ({ id, label: id })) },
]
/** An app's own source, with only what these need of one. */
class Own {
	fields = FIELDS
	can = { edit: true, deleteRows: true }
	rows = $state<string[]>([])
	values = $state<Record<string, Record<string, Value>>>({})
	constructor(n: number) {
		for (let i = 0; i < n; i++) this.put(`r${i}`, i)
	}
	put(id: string, at: number) {
		const k = Number(id.slice(1))
		this.values[id] = { name: `Row ${id}`, kind: ['a', 'b', 'c'][k % 3], tags: ['x', 'y'].filter((_, i) => (k >> i) & 1) }
		this.rows.splice(at, 0, id)
	}
	cell(row: string, field: string) {
		return { value: this.values[row]?.[field] ?? null }
	}
	write(edits: { row: string; field: string; value: Value }[]) {
		for (const e of edits) this.values[e.row][e.field] = e.value
	}
	removeRows(ids: string[]) {
		for (const id of ids) this.rows.splice(this.rows.indexOf(id), 1)
	}
}
const opened = (source: Own, view: Partial<ViewConfig> = {}) => {
	const vm = new ViewModel(source as unknown as DataSource, makeView(FIELDS, view))
	return vm
}

describe('a source that changes its list of rows in place', () => {
	it('deletes the row that is selected, each time', () => {
		const s = new Own(40)
		const vm = opened(s)
		for (const id of ['r3', 'r12', 'r20', 'r5']) {
			vm.sel.pickRow(id, 'toggle')
			flushSync()
			expect(pickedInOrder(vm)).toEqual([id])
			vm.removeRows(pickedInOrder(vm))
			flushSync()
			expect(s.rows).not.toContain(id)
		}
		expect(s.rows).toHaveLength(36)
	})

	it.each([
		['as it is', {}],
		['filtered and sorted', { filters: [{ id: 'f', field: 'kind', op: 'isNot', value: ['b'] }], sorts: [{ field: 'name', dir: 'desc' }] }],
		['grouped', { group: { field: 'kind', collapsed: [] } }],
		['in several groups', { group: { field: 'tags', collapsed: [] } }],
	] as [string, Partial<ViewConfig>][])('finds each row where it is, whatever changed: %s', (_, view) => {
		let seed = 11
		const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
		const s = new Own(30)
		const vm = opened(s, view)
		let next = 30
		for (let k = 0; k < 120; k++) {
			;[
				() => s.put(`r${next++}`, rnd(s.rows.length + 1)),
				() => s.rows.splice(rnd(s.rows.length), 1),
				() => s.rows.reverse(),
				() => {
					s.put(`r${next++}`, 0)
					const id = s.rows.shift()!
					s.rows[rnd(s.rows.length)] = id
				},
				() => s.rows.push(s.rows.splice(rnd(s.rows.length), 1)[0]),
			][rnd(5)]()
			flushSync()
			const rows = vm.rows
			for (const id of [...s.rows, 'gone']) expect(placeOf(rows)(id), id).toBe(rows.indexOf(id))
			for (const g of vm.result.groups ?? []) for (const id of s.rows) expect(placeInGroup(g.rows, id), id).toBe(g.rows.indexOf(id))
			vm.sel.clear()
			const picked = new Set([rows[rnd(rows.length)], rows[rnd(rows.length)]])
			for (const id of picked) vm.sel.pickRow(id, 'toggle')
			expect([...new Set(pickedInOrder(vm))]).toEqual([...new Set(rows.filter((r) => picked.has(r)))])
			vm.sel.clear()
			const at = rnd(rows.length)
			vm.sel.pickRow(rows[at])
			const from = rows.indexOf(rows[at])
			stepItem(vm, 1)
			expect(pickedInOrder(vm)[0]).toBe(rows[Math.min(from + 1, rows.length - 1)])
		}
	})
})
