// A change to a searched view asks the search about the rows it touched, never every row again.
import { afterEach, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { MemorySource } from '../sources/memory.svelte'
import { ViewModel } from '../view-model.svelte'
import type { Field } from './model'
import { makeView } from './view'

afterEach(() => vi.restoreAllMocks())

const ROWS = 5000
const fields: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'no', name: 'No.', type: 'number' },
	{ id: 'by', name: 'By', type: 'text' },
]
const open = (search: string) => {
	const source = new MemorySource(structuredClone(fields), Array.from({ length: ROWS }, (_, i) => ({ id: `r${i}`, values: { name: `Work ${i}`, no: ROWS + i, by: `Maker ${i}` } })))
	const view = $state(makeView(fields, { search }))
	return { source, vm: new ViewModel(source, view) }
}

it('looks for the search in what changed alone, and shows what searching every row again would', () => {
	const stop = $effect.root(() => {
		const { source, vm } = open('work 1')
		$effect(() => void vm.rows)
		flushSync()
		let asked = 0
		for (const how of ['includes', 'indexOf'] as const) {
			const own = String.prototype[how] as (what: string, at?: number) => never
			vi.spyOn(String.prototype, how).mockImplementation(function (this: unknown, what: string, at?: number) {
				if (what === 'work 1') asked++
				return own.call(this as string, what, at)
			})
		}
		const edit = (row: string, field: string, value: string | number) => {
			asked = 0
			source.write([{ row, field, value }])
			flushSync()
			return asked
		}
		expect(edit('r1', 'no', 7), 'another value of a row it finds').toBeLessThan(20)
		expect(vm.rows).toContain('r1')
		expect(edit('r1', 'name', 'Piece 1'), 'a row it no longer finds').toBeLessThan(20)
		expect(vm.rows).not.toContain('r1')
		expect(edit('r2', 'by', 'after Work 1'), 'a row it finds now').toBeLessThan(20)
		expect(vm.rows).toContain('r2')
		vi.restoreAllMocks()
		const says = (id: string) => fields.some((f) => String(source.cell(id, f.id).value).toLowerCase().includes('work 1'))
		expect(vm.rows).toEqual(source.rows.filter(says))
	})
	stop()
})
