// What the selection draws on a table's values: after any press, key or change, each value's frame,
// focus, editor and fill handle are what the selection itself says of that value.
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import Table from './Table.svelte'
import { ViewModel } from '../view-model.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)
vi.setConfig({ testTimeout: 60_000 })

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'tags', name: 'Tags', type: 'multi', options: [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }] },
	{ id: 'qty', name: 'Count', type: 'number' },
	{ id: 'note', name: 'Note', type: 'text' },
]

for (const grouped of [false, true])
	it(`shows what the selection says of each value after every change${grouped ? ', with rows in two groups' : ''}`, () => {
		let seed = 7
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${rnd(50)}`, tags: [['a'], ['a', 'b'], []][rnd(3)], qty: rnd(9), note: '' } })))
		const view = $state(makeView(source.fields, { kind: 'table' }))
		if (grouped) view.group = { field: 'tags', collapsed: [] }
		const vm = new ViewModel(source, view)
		render(Table, { vm })
		const drawn = () =>
			[...document.querySelectorAll<HTMLElement>('[data-cell]')].map((el) => {
				const has = (c: string) => (el.classList.contains(c) ? c : '-')
				return `${el.dataset.row} ${el.dataset.field} ${['in', 't', 'b', 'l', 'r', 'focus', 'editing', 'hasfill'].map(has).join(' ')} ${el.ariaSelected} ${el.querySelector('textarea, input, [contenteditable], [role="textbox"]') ? 'editor' : ''}`
			})
		const said = () => {
			const { rect } = vm.sel
			const cols = vm.fieldIds
			return [...document.querySelectorAll<HTMLElement>('[data-cell]')].map((el) => {
				const [row, field] = [el.dataset.row!, el.dataset.field!]
				const [i, j] = [vm.rows.indexOf(row), cols.indexOf(field)]
				const on = !!rect && i >= rect.r0 && i <= rect.r1 && j >= rect.c0 && j <= rect.c1
				const editing = vm.sel.isEditing(row, field)
				const marks = [on, on && i === rect.r0, on && i === rect.r1, on && j === rect.c0, on && j === rect.c1, vm.sel.isFocus(row, field), editing, on && i === rect.r1 && j === rect.c1 && !vm.sel.editing]
				return `${row} ${field} ${['in', 't', 'b', 'l', 'r', 'focus', 'editing', 'hasfill'].map((c, n) => (marks[n] ? c : '-')).join(' ')} ${on} ${editing ? 'editor' : ''}`
			})
		}
		const at = () => ({ row: vm.rows[rnd(vm.rows.length)], field: vm.fieldIds[rnd(vm.fieldIds.length)] })
		const seen = new Set<string>()
		for (let step = 0; step < 120; step++) {
			const what = ['pick', 'pick', 'extend', 'extend', 'edit', 'done', 'all', 'none', 'write', 'undo', 'sort', 'remove', 'tick'][rnd(13)]
			seen.add(what)
			if (what === 'pick') vm.sel.pick(at())
			else if (what === 'extend') vm.sel.pick(at(), true)
			else if (what === 'edit') vm.sel.edit({ ...at(), field: 'note' })
			else if (what === 'done') vm.cancelEdit()
			else if (what === 'all') vm.sel.selectAll()
			else if (what === 'none') vm.sel.clear()
			else if (what === 'write') source.write([{ row: at().row, field: 'qty', value: rnd(9) }], 'Count')
			else if (what === 'undo') source.undo()
			else if (what === 'sort') view.sorts = view.sorts.length ? [] : [{ field: 'qty', dir: 'desc' }]
			else if (what === 'remove') source.rows.length > 8 && source.removeRows([at().row])
			else vm.sel.pickRow(at().row, 'toggle')
			flushSync()
			expect(drawn(), `step ${step}: ${what}`).toEqual(said())
		}
		expect(seen.size).toBe(11)
	})
