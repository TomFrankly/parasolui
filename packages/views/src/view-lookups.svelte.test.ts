// A row's place is looked up (core/places), never searched for down the list: with many rows, what a
// person does to one of them mustn't go over all of them once per row. And what a view says of a
// row's place, parent and sub-items is what going over the list says.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { ViewModel } from './view-model.svelte'
import { MemorySource } from './sources/memory.svelte'
import { makeView, type Field, type ViewConfig } from './core'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'parent', name: 'Parent', type: 'text' },
	{ id: 'section', name: 'Section', type: 'choice', options: ['a', 'b', 'c'].map((id) => ({ id, label: id })) },
]
const COUNT = 2000
function model(more: Partial<ViewConfig> = {}) {
	const s = new MemorySource(structuredClone(FIELDS), Array.from({ length: COUNT }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, section: 'abc'[i % 3], parent: i % 5 ? null : `r${(i * 7) % COUNT}` } })))
	const view = $state<ViewConfig>({ ...makeView(s.fields, { kind: 'list' }), ...more })
	const vm = new ViewModel(s, view)
	vm.reveal = () => {}
	const stop = $effect.root(() => {
		$effect(() => void [vm.order, vm.rows])
	})
	flushSync()
	return { s, vm, stop }
}
afterEach(() => vi.restoreAllMocks())

describe('a row looked up in a view', () => {
	for (const [how, more] of Object.entries({ plain: {}, sorted: { sorts: [{ field: 'name', dir: 'desc' }] }, grouped: { group: { field: 'section', collapsed: [] } }, nested: { subitems: { field: 'parent' } } }) as [string, Partial<ViewConfig>][])
		it(`isn't searched for down the list (${how})`, () => {
			const { s, vm, stop } = model(more)
			const id = 'r1500'
			const searched: string[] = []
			for (const name of ['includes', 'indexOf', 'findIndex', 'lastIndexOf'] as const) {
				const own = Array.prototype[name] as (...a: unknown[]) => unknown
				vi.spyOn(Array.prototype, name).mockImplementation(function (this: unknown[], ...a: unknown[]) {
					if (this.length > COUNT / 4 && typeof this[0] === 'string') searched.push(`${name} at ${new Error().stack?.split('\n').slice(2, 4).join(' ')}`)
					return own.apply(this, a) as never
				})
			}
			const steps: Record<string, () => unknown> = {
				select: () => (vm.sel.rows = [id]),
				rename: () => vm.rename(id),
				title: () => vm.setTitle(id, 'New'),
				open: () => vm.open(id),
				next: () => vm.step(1),
				close: () => vm.close(),
				above: () => vm.insertBeside(id, 'above'),
				duplicate: () => vm.duplicate([id]),
				move: () => vm.moveSelected('down'),
				drag: () => vm.moveRowsBefore([id], 'r3'),
				parent: () => vm.parentOf(id),
				remove: () => vm.removeRows([id]),
				undo: () => vm.undo(),
			}
			for (const [what, step] of Object.entries(steps)) {
				step()
				flushSync()
				expect(searched, what).toEqual([])
			}
			expect(s.has(id)).toBe(true)
			stop()
		})

	it('has the place, parent and sub-items that going over the list gives', () => {
		const { s, vm, stop } = model({ subitems: { field: 'parent' } })
		let seed = 3
		const rnd = (n: number) => Math.floor(((seed = (seed * 48271) % 2147483647) / 2147483647) * n)
		const parent = (id: string) => {
			const p = s.cell(id, 'parent').value as string | null
			return p && p !== id && s.rows.includes(p) ? p : null
		}
		for (let k = 0; k < 60; k++) {
			const any = () => s.rows[rnd(s.rows.length)]
			const step = [
				() => s.write([{ row: any(), field: 'parent', value: [any(), 'gone', null][rnd(3)] }]),
				() => vm.removeRows([any(), any()]),
				() => vm.undo(),
				() => vm.redo(),
				() => s.moveRows([any(), any()], rnd(s.rows.length)),
				() => s.addRow(rnd(s.rows.length)),
				() => s.restoreRows(s.trashed().slice(0, 3).map((t) => t.id)),
			][rnd(7)]
			step()
			flushSync()
			const from = [any(), any()]
			const under: string[] = []
			const rows = [...s.rows]
			const parents = rows.map(parent)
			const walk = (id: string) => {
				rows.forEach((r, i) => { if (parents[i] === id && !under.includes(r) && !from.includes(r)) (under.push(r), walk(r)) })
			}
			from.forEach(walk)
			expect(new Set(vm.subtreeOf(from)), `${k} ${step}`).toEqual(new Set(under))
			expect(from.map((id) => vm.parentOf(id))).toEqual(from.map(parent))
			expect(from.map((id) => vm.position(id))).toEqual(from.map((id) => vm.order.indexOf(id)))
		}
		stop()
	})
})

describe('what is selected', () => {
	it('is told again when the rows change only while some are selected', () => {
		const { vm, stop } = model()
		let told = 0
		const off = $effect.root(() => {
			$effect(() => void (vm.selection, told++))
		})
		flushSync()
		const after = (change: () => void) => {
			told = 0
			change()
			flushSync()
			return told
		}
		expect(after(() => (vm.view.sorts = [{ field: 'name', dir: 'desc' }]))).toBe(0)
		expect(after(() => vm.sel.pickRow('r7'))).toBe(1)
		expect(vm.selection.rows).toEqual(['r7'])
		expect(after(() => (vm.view.sorts = []))).toBe(1)
		off()
		stop()
	})
})
