// Copying values and pasting them in the same table gives the same values: nothing rounded, no date
// moved, no option split or swapped for another. And a paste changes only what it covers, keeps the
// old value where the text doesn't fit, and says how many values it really wrote.
import { describe, expect, it } from 'vitest'
import { MemorySource } from '../sources/memory.svelte'
import { ViewModel } from '../view-model.svelte'
import { exportCSV, importCSV, makeView, type Field, type Value } from '../core'
import { NAME, oneField, opt } from './helpers'

const OPTIONS = [opt('a', 'Red'), opt('b', 'Red, dark'), opt('c', 'red')]
const CASES: [string, Partial<Field>, Value][] = [
	['plain text', { type: 'text', plain: true }, 'a "b" c'],
	['text with a line break', { type: 'text' }, 'one\ntwo'],
	['text with a tab', { type: 'text' }, 'one\ttwo'],
	['text in quotes', { type: 'text' }, '"hi" he said'],
	['text with spaces round it', { type: 'text' }, '  pad  '],
	['text with leading zeros', { type: 'text' }, '007'],
	['emoji and right-to-left text', { type: 'text' }, '👩‍👩‍👧 שלום'],
	['bold text', { type: 'text' }, { rich: [[{ text: 'bold', bold: true }]] }],
	['a link in text', { type: 'text' }, { rich: [[{ text: 'site', link: 'https://example.com/' }]] }],
	['a number with commas', { type: 'number' }, 1234567.5],
	['a big whole number', { type: 'number' }, 9007199254740991],
	['a number past six decimals', { type: 'number' }, 0.1234567891],
	['a very small number', { type: 'number' }, 1e-9],
	['a number shown with no decimals', { type: 'number', decimals: 0 }, 2.75],
	['a checkbox', { type: 'checkbox' }, true],
	['a choice', { type: 'choice', options: OPTIONS }, 'b'],
	['a choice whose name another has in capitals', { type: 'choice', options: OPTIONS }, 'c'],
	['choices', { type: 'multi', options: [opt('x', 'X'), opt('y', 'Y')] }, ['y', 'x']],
	['choices, one with a comma', { type: 'multi', options: OPTIONS }, ['b']],
	['a day', { type: 'date' }, '2026-11-12'],
	['a day as day/month/year', { type: 'date', dateFormat: 'dmy' }, '2026-11-12'],
	['a day as day/month/year past the 12th', { type: 'date', dateFormat: 'dmy' }, '2026-11-25'],
	['a day as year/month/day', { type: 'date', dateFormat: 'ymd' }, '2026-11-12'],
	['a day with this year hidden', { type: 'date', dateFormat: 'hide-year' }, `${new Date().getFullYear()}-11-12`],
	['a moment with seconds', { type: 'date' }, '2026-11-12T10:20:30'],
	['a moment with a time zone', { type: 'date' }, '2026-11-12T10:20:00+09:00'],
	['a link', { type: 'url' }, 'https://example.com/a,b'],
	['a picture with its credit', { type: 'image' }, { src: 'https://example.com/a.png', credit: 'Someone' } as unknown as Value],
]

describe('copy, then paste into another row of the same table', () => {
	it.each(CASES)('%s', (_, f, value) => {
		const { source, vm } = oneField(f, value)
		vm.sel.pick({ row: 'one', field: 'f' })
		const text = vm.copy()
		vm.sel.pick({ row: 'two', field: 'f' })
		vm.paste(text)
		expect(source.cell('two', 'f').value).toEqual(value)
		expect(source.cell('one', 'f').value).toEqual(value)
	})
})

describe('export as CSV, then import it', () => {
	it.each(CASES.filter(([, f]) => f.type !== 'image'))('%s', (_, f, value) => {
		const { source } = oneField(f, value)
		importCSV(source, exportCSV(source, ['one'], ['name', 'f']))
		expect(source.cell(source.rows[2], 'f').value).toEqual(value)
	})
})

describe('what a paste reaches', () => {
	const grid = (n: number) => {
		const fields: Field[] = [structuredClone(NAME), ...['b', 'c', 'd'].map((id) => ({ id, name: id, type: 'text', plain: true }) as Field)]
		const source = new MemorySource(fields, Array.from({ length: n }, (_, i) => ({ id: `r${i}`, values: { name: `n${i}`, b: `b${i}`, c: `c${i}`, d: `d${i}` } })))
		const vm = new ViewModel(source, makeView(source.fields, { kind: 'table' }))
		return { source, vm, at: (r: number) => Object.values(source.data[r].values) }
	}
	it('a line shorter than the rest leaves the values past its end alone', () => {
		const { vm, at } = grid(3)
		vm.sel.pick({ row: 'r0', field: 'name' })
		vm.paste('A\tB\tC\nD')
		expect(at(0)).toEqual(['A', 'B', 'C', 'd0'])
		expect(at(1)).toEqual(['D', 'b1', 'c1', 'd1'])
		expect(at(2)).toEqual(['n2', 'b2', 'c2', 'd2'])
	})
	it('one value with a line break pasted on the last row adds no row', () => {
		const { source, vm } = grid(2)
		vm.sel.pick({ row: 'r1', field: 'b' })
		vm.paste('"one\ntwo\nthree"')
		expect(source.cell('r1', 'b').value).toBe('one\ntwo\nthree')
		expect(source.rows).toEqual(['r0', 'r1'])
	})
	it('lines past the last row become rows, and one undo takes them back', () => {
		const { source, vm, at } = grid(2)
		vm.sel.pick({ row: 'r1', field: 'c' })
		vm.paste('1\t2\n3\t4\n5\t6')
		expect(source.rows).toHaveLength(4)
		expect(at(1)).toEqual(['n1', 'b1', '1', '2'])
		vm.undo()
		expect(source.rows).toEqual(['r0', 'r1'])
		expect(at(1)).toEqual(['n1', 'b1', 'c1', 'd1'])
	})
	it('says so when values pasted past the last column were left out', () => {
		const { vm, at } = grid(2)
		vm.sel.pick({ row: 'r0', field: 'd' })
		vm.paste('1\t2\t3')
		expect(at(0)).toEqual(['n0', 'b0', 'c0', '1'])
		expect(vm.note).not.toBe('Pasted a value')
	})
	it('in a grouped view, lines past the last row are not dropped without a word', () => {
		const { source, vm } = grid(2)
		vm.view.group = { field: 'b', collapsed: [] }
		vm.sel.pick({ row: 'r1', field: 'c' })
		vm.paste('1\n2\n3')
		expect(source.rows.length === 4 || vm.note !== 'Pasted a value').toBe(true)
	})
	it('text that does not fit keeps the old value, and is not counted as pasted', () => {
		const { source, vm } = oneField({ type: 'number' }, 5)
		vm.sel.pick({ row: 'one', field: 'f' })
		vm.paste('about five')
		expect(source.cell('one', 'f').value).toBe(5)
		expect(vm.note).not.toMatch(/^Pasted/)
	})
	it('typed text that does not fit is not dropped without a word', () => {
		const { source, vm } = oneField({ type: 'number' }, 5)
		vm.startEdit({ row: 'one', field: 'f' })
		vm.commitEdit('about five', null)
		expect(source.cell('one', 'f').value).toBe(5)
		expect(vm.note).not.toBe('')
	})
	it('a checkbox keeps its tick when the text pasted is not a yes or a no', () => {
		const { source, vm } = oneField({ type: 'checkbox' }, true)
		vm.sel.pick({ row: 'one', field: 'f' })
		vm.paste('Some words')
		expect(source.cell('one', 'f').value).toBe(true)
	})
	it('words with a number in them do not become a date', () => {
		const { source, vm } = oneField({ type: 'date' }, '2026-11-12')
		vm.sel.pick({ row: 'one', field: 'f' })
		vm.paste('Item 5')
		expect(source.cell('one', 'f').value).toBe('2026-11-12')
	})
	it('a read-only property keeps its value', () => {
		const { source, vm } = oneField({ type: 'text', readOnly: true }, 'kept')
		vm.sel.pick({ row: 'one', field: 'name' })
		vm.paste('A\tB')
		expect(source.cell('one', 'f').value).toBe('kept')
		expect(source.cell('one', 'name').value).toBe('A')
	})
	it('an empty value pasted empties the value it lands on, as a spreadsheet does, and undo brings it back', () => {
		const { source, vm } = oneField({ type: 'number' }, 5)
		vm.sel.pick({ row: 'one', field: 'name' })
		vm.paste('A\t')
		expect(source.cell('one', 'f').value).toBeNull()
		vm.undo()
		expect(source.cell('one', 'f').value).toBe(5)
	})
})
