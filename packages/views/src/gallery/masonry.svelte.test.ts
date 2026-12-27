// A masonry gallery's columns: a group's cards dealt across them in turn, whatever was added, moved,
// written, grouped or resized since, though a column whose cards didn't change is left as it was.
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'

let width = 1000
const ro = globalThis.ResizeObserver
const resized = new Set<(entries: never[]) => void>()
beforeAll(async () => {
	vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
	globalThis.ResizeObserver = class {
		constructor(private readonly on: (entries: never[]) => void) {
			resized.add(on)
		}
		observe() {}
		unobserve() {}
		disconnect() {
			resized.delete(this.on)
		}
	} as unknown as typeof ResizeObserver
	await loadAll()
})
afterEach(cleanup)
afterAll(() => {
	vi.restoreAllMocks()
	globalThis.ResizeObserver = ro
})

const options = ['x', 'y', 'z'].map((id) => ({ id, label: id }))
const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'tag', name: 'Tag', type: 'multi', options },
]

it('deals each group across the columns in turn after every change', async () => {
	let seed = 3
	const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
	const some = () => options.filter(() => rnd(2)).map((o) => o.id)
	const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 23 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, tag: some() } })))
	const view = $state(makeView(source.fields, { kind: 'gallery' }))
	view.gallery.masonry = true
	render(ViewHost, { source, view })
	await screen.findByTestId('gallery')
	const drawn = () => [...document.querySelectorAll('.dv-masonry')].map((m) => [...m.querySelectorAll('.dv-col')].map((c) => [...c.querySelectorAll<HTMLElement>('[data-row-id]')].map((r) => r.dataset.rowId)))
	const check = (what: string) => {
		const cols = document.querySelectorAll('.dv-masonry')[0]?.querySelectorAll('.dv-col').length ?? 0
		expect(cols, what).toBe(width > 700 ? 4 : 2)
		const lists = !view.group ? [source.rows] : [...options.map((o) => source.rows.filter((r) => (source.cell(r, 'tag').value as string[])?.includes(o.id))), source.rows.filter((r) => !(source.cell(r, 'tag').value as string[])?.length)]
		const shown = lists.filter((l) => l.length).map((l) => Array.from({ length: cols }, (_, c) => l.filter((_, i) => i % cols === c)))
		expect(drawn().filter((m) => m.flat().length), what).toEqual(shown)
	}
	check('first')
	for (let step = 0; step < 60; step++) {
		const what = ['add', 'remove', 'move', 'tag', 'group', 'width', 'title'][rnd(7)]
		const id = source.rows[rnd(source.rows.length)]
		if (what === 'add') source.addRow(rnd(2) ? undefined : rnd(source.rows.length))
		else if (what === 'remove') source.rows.length > 12 && source.removeRows([id])
		else if (what === 'move') source.moveRows([id], rnd(source.rows.length))
		else if (what === 'tag') source.write([{ row: id, field: 'tag', value: some() }], 'Tag')
		else if (what === 'title') source.write([{ row: id, field: 'name', value: `new ${step}` }], 'Name')
		else if (what === 'group') view.group = view.group ? undefined : { field: 'tag', collapsed: [] }
		else {
			width = width > 700 ? 500 : 1000
			for (const on of resized) on([])
		}
		flushSync()
		check(`step ${step}: ${what}`)
	}
}, 30_000)
