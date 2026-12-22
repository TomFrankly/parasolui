// Undo and redo over a memory source: they bring back exactly what was there and never take away
// what the step didn't make.
import { describe, expect, it } from 'vitest'
import { MemorySource, type MemoryRow } from '../sources/memory.svelte'
import { ViewModel } from '../view-model.svelte'
import { makeView, NO_GROUP, type Field } from '../core'
import { NAME, opt, stored } from './helpers'

const FIELDS = (): Field[] => [structuredClone(NAME), { id: 'n', name: 'N', type: 'number' }, { id: 's', name: 'Status', type: 'choice', options: [opt('a', 'A'), opt('b', 'B')] }, { id: 'up', name: 'Parent', type: 'ref' }]
const ROWS = (): MemoryRow[] => [3, 1, 2].map((n, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, n, s: i ? 'a' : 'b' } }))
function make(rows = ROWS()) {
	const source = new MemorySource(FIELDS(), rows)
	const vm = new ViewModel(source, makeView(source.fields, { kind: 'table' }))
	return { source, vm }
}

describe('undo', () => {
	it('of the row a page was written in does not lose the page without a word', () => {
		const { source, vm } = make()
		const id = vm.addRow()!
		vm.commitEdit('Meeting notes', null)
		source.setBody(id, { type: 'doc', content: 'an hour of typing' })
		while (source.canUndo) vm.undo()
		// The row may go, but then it's in the Trash with its page, or the person was told.
		const kept = source.rows.includes(id) || source.trashed().some((t) => t.id === id)
		expect(kept || /page/i.test(vm.note)).toBe(true)
	})
	it('after the app set new rows does not bring the old ones back over them', () => {
		const { source, vm } = make()
		vm.clear([{ row: 'r0', field: 'n' }])
		source.data = [{ id: 'new', values: { name: 'From the server' } }]
		vm.undo()
		expect(source.rows).toContain('new')
	})
	it('after typing in a page takes back only the last change to the rows', () => {
		const { source, vm } = make()
		vm.setAll([{ row: 'r0', field: 'n' }], '10')
		vm.view.sorts = [{ field: 'n', dir: 'asc' }]
		vm.sortViewOnce()
		source.setBody('r1', { a: 1 })
		source.setBody('r1', { a: 2 })
		// One undo for the sort: the rows' order and the sort rule are back, the value stays.
		vm.undo()
		expect(source.rows).toEqual(['r0', 'r1', 'r2'])
		expect(vm.view.sorts).toHaveLength(1)
		expect(source.cell('r0', 'n').value).toBe(10)
	})
	it('of an edit made before typing in a page leaves the page', () => {
		const { source, vm } = make()
		vm.setAll([{ row: 'r0', field: 'n' }], '10')
		source.setBody('r0', { a: 1 })
		vm.undo()
		expect(source.body('r0')).toEqual({ a: 1 })
		expect(source.cell('r0', 'n').value).toBe(3)
	})
	it('from the toast of a delete works after typing in a page', () => {
		const { source, vm } = make()
		let undo = () => {}
		vm.toaster = { show: (t: { action?: { onClick?: () => void } }) => ((undo = () => t.action?.onClick?.()), 'id'), dismiss() {} } as unknown as typeof vm.toaster
		vm.removeRows(['r0'])
		source.setBody('r1', { a: 1 })
		undo()
		expect(source.rows).toEqual(['r0', 'r1', 'r2'])
	})
	it('from the toast of a delete works after a row arrived from outside', () => {
		const { source, vm } = make()
		let undo = () => {}
		vm.toaster = { show: (t: { action?: { onClick?: () => void } }) => ((undo = () => t.action?.onClick?.()), 'id'), dismiss() {} } as unknown as typeof vm.toaster
		vm.removeRows(['r0'])
		source.put({ id: 'r2', values: { name: 'Changed elsewhere', n: 2, s: 'a' } })
		undo()
		expect(source.rows).toContain('r0')
	})
	it('of a deleted group brings back the option, its color, its rows and its place in the view', () => {
		const { source, vm } = make()
		vm.view.kind = 'board'
		vm.view.group = { field: 's', order: { by: 'manual', keys: ['b', 'a', NO_GROUP] }, collapsed: [] }
		const was = [stored(source), JSON.stringify(vm.view)]
		vm.deleteGroup('b')
		expect(source.cell('r0', 's').value ?? null).toBeNull()
		vm.undo()
		expect(stored(source)).toBe(was[0])
		expect(JSON.stringify(vm.view)).toBe(was[1])
	})
	it('of a deleted option, property and duplicate brings back exactly what was there', () => {
		const { source } = make()
		for (const act of [() => source.updateField('s', { options: [opt('a', 'A')] }), () => source.removeField('s'), () => source.duplicateField('s'), () => source.setFormula('n', '{Name}', 'replace'), () => source.moveField('s', 'n'), () => source.removeRows(['r1', 'r2'])]) {
			const was = stored(source)
			act()
			expect(stored(source)).not.toBe(was)
			source.undo()
			expect(stored(source)).toBe(was)
		}
	})
	it('of a step that failed half way is there, or the half it did is taken back', () => {
		const { source } = make()
		const was = stored(source)
		expect(() =>
			source.transact('Import', () => {
				source.write([{ row: 'r0', field: 'n', value: 99 }])
				throw new Error('bad line')
			}),
		).toThrow('bad line')
		// What it reads as and what it stores agree, and the next edit doesn't carry the failed half in.
		if (source.cell('r0', 'n').value !== 3) source.undo()
		expect(source.cell('r0', 'n').value).toBe(3)
		source.write([{ row: 'r1', field: 'n', value: 7 }])
		source.undo()
		expect(stored(source)).toBe(was)
	})
})

describe('redo', () => {
	it('of deleting a row that arrived from outside deletes it again', () => {
		const { source, vm } = make()
		source.put({ id: 'new', values: { name: 'Arrived' } })
		vm.removeRows(['new'])
		source.undo()
		expect(source.rows).toContain('new')
		source.redo()
		expect(source.rows).not.toContain('new')
	})
})

describe('the Trash', () => {
	it('restores a row with its page, in its place', () => {
		const { source } = make()
		source.setBody('r1', { a: 1 })
		const was = stored(source)
		source.removeRows(['r1'])
		source.write([{ row: 'r0', field: 'n', value: 3.5 }])
		source.write([{ row: 'r0', field: 'n', value: 3 }])
		source.restoreRows(['r1'])
		expect(stored(source)).toBe(was)
		expect(source.body('r1')).toEqual({ a: 1 })
	})
	it('says when rows are deleted for good, so what an app saves lets them go', () => {
		const { source } = make()
		source.removeRows(['r1'])
		let told = 0
		source.subscribe(() => told++)
		source.purgeRows(['r1'])
		expect(told).toBeGreaterThan(0)
	})
	it('deleting a row for good leaves the undo of other changes', () => {
		const { source } = make()
		source.removeRows(['r1'])
		source.write([{ row: 'r0', field: 'n', value: 99 }])
		source.purgeRows(['r1'])
		expect(source.canUndo).toBe(true)
	})
	it('restores values that fit the property as it is now', () => {
		const { source } = make()
		source.removeRows(['r1'])
		source.updateField('n', { type: 'text' })
		source.restoreRows(['r1'])
		expect(source.cell('r1', 'n').value).toBe('1')
	})
	it('a deleted parent and child both restored are parent and child again', () => {
		const rows = ROWS()
		rows[1].values.up = ['r0']
		const { source } = make(rows)
		source.removeRows(['r0'])
		source.removeRows(['r1'])
		source.restoreRows(['r1'])
		source.restoreRows(['r0'])
		expect(source.rows).toEqual(['r0', 'r1', 'r2'])
		expect(source.cell('r1', 'up').value).toEqual(['r0'])
	})
})

describe('what a source does not let people do', () => {
	it('delete: rows stay when values and rows can not be changed', () => {
		const { source, vm } = make()
		source.can = { ...source.can, edit: false }
		vm.removeRows(['r0'])
		expect(source.rows).toContain('r0')
	})
	it('a read-only view does not delete', () => {
		const source = new MemorySource(FIELDS(), ROWS())
		const vm = new ViewModel(source, makeView(source.fields, { kind: 'table' }), { readOnly: true })
		vm.removeRows(['r0'])
		expect(source.rows).toContain('r0')
	})
	it('new options: typing one does not make it when properties can not be changed', () => {
		const { source, vm } = make()
		source.can = { ...source.can, editFields: false }
		vm.setAll([{ row: 'r0', field: 's' }], 'Brand new')
		expect(source.fields[2].options).toHaveLength(2)
	})
	it('edit a value: typing, paste, clear and fill change nothing', () => {
		const { source, vm } = make()
		source.can = { ...source.can, edit: false }
		const was = stored(source)
		vm.startEdit({ row: 'r0', field: 'n' })
		vm.commitEdit('9', null)
		vm.sel.pick({ row: 'r0', field: 'n' })
		vm.sel.pick({ row: 'r2', field: 'n' }, true)
		vm.paste('9')
		vm.clear()
		vm.fillDown()
		expect(stored(source)).toBe(was)
	})
})
	it('delete: `removeRows` says so by itself, either way', () => {
		const { source, vm } = make()
		source.can = { ...source.can, edit: false, removeRows: true }
		vm.removeRows(['r0'])
		expect(source.rows).not.toContain('r0')
		source.can = { ...source.can, edit: true, removeRows: false }
		vm.removeRows(['r1'])
		expect(source.rows).toContain('r1')
	})
