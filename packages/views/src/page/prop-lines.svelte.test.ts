// A page keeps each property's line while its value reads the same, so writing one draws one: what
// shows must still be what a page opened from the same rows shows, whatever was written, undone,
// stepped to or renamed in between.
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import ItemPage from './ItemPage.svelte'
import PageProperties from './PageProperties.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { ViewModel } from '../view-model.svelte'
import { fieldKinds } from '../parts/field-kinds'
import { propLines } from './prop-lines'
import { makeView, setRefResolver } from '../core'
import type { Field, Value } from '../core/model'
import { loadAll } from '../load-all'
import { resetKitHost } from '@parasolui/ui/host'

vi.setConfig({ testTimeout: 20_000, hookTimeout: 30_000 })
beforeAll(loadAll)
afterEach(() => (cleanup(), resetKitHost(), setRefResolver(null)))

const OPTIONS = ['One', 'Two', 'Three'].map((label) => ({ id: label.toLowerCase(), label }))
const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number', unit: 'km' },
	{ id: 'done', name: 'Done', type: 'checkbox' },
	{ id: 'on', name: 'On', type: 'date' },
	{ id: 'one', name: 'One', type: 'choice', options: OPTIONS },
	{ id: 'tags', name: 'Tags', type: 'multi', options: OPTIONS },
	{ id: 'site', name: 'Site', type: 'url' },
	{ id: 'link', name: 'Link', type: 'ref', refKinds: ['thing'] },
	{ id: 'links', name: 'Links', type: 'ref', refKinds: ['thing'], many: true },
	{ id: 'said', name: 'Said', type: 'text', formula: '{Name} {N}' },
	{ id: 'calc', name: 'Calc', type: 'number', computed: 'Twice N', readOnly: true, formula: '{N} * 2' },
]
const VALUES: Record<string, Value[]> = {
	name: ['', 'Alpha', 'Bravo', 'é', '\u{1F469}‍\u{1F680}', null],
	n: [null, 0, -0, NaN, 3, 3, 1e21, 'text'],
	done: [true, false, null],
	on: [null, '2026-03-01', '2026-03-01T09:30', 'soon'],
	one: [null, 'one', 'two', 'gone'],
	tags: [null, [], ['one'], ['one'], ['one', 'three'], ['gone']],
	site: [null, '', 'https://example.com', 'nope'],
	link: [null, 'thing:1', 'thing:2', 'thing:9'],
	links: [null, [], ['thing:1'], ['thing:1', 'thing:2']],
	said: ['typed', 'typed', null, ''],
}

/** What the page's properties show, without the ids each mount makes of its own. */
const shown = (el: HTMLElement) => [...el.querySelectorAll('[data-field-list], [data-testid="page-properties-toggle"], [data-testid="page-calculated-toggle"]')].map((e) => e.outerHTML.replace(/<!--.*?-->/g, '').replace(/ (id|for|aria-describedby|aria-labelledby|aria-controls)="[^"]*"/g, ''))

for (const raw of [true, false])
	it(`shows what a new page does, after any writes, undos and steps (raw ${raw})`, async () => {
		let seed = 17
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		const pick = (field: string) => structuredClone(VALUES[field][rnd(VALUES[field].length)])
		const names = $state<Record<string, string>>({ 'thing:1': 'First', 'thing:2': 'Second' })
		setRefResolver({ resolve: (id) => (id in names ? { name: names[id], kind: 'thing' } : null) })
		const ids = ['a', 'b', 'c']
		const rows = ids.map((id) => ({ id, values: Object.fromEntries(FIELDS.filter((f) => f.id in VALUES && f.id !== 'said').map((f) => [f.id, pick(f.id)])) }))
		const source = new MemorySource(structuredClone(FIELDS), rows, { raw })
		const view = $state(makeView(source.fields, { kind: 'table' }))
		const vm = new ViewModel(source, view)
		const pages = [
			() => ({ C: ItemPage, props: { vm, id: 'a', as: 'side' as const } }),
			() => ({ C: PageProperties, props: { vm, id: 'a', fields: source.fields.filter((f) => !f.primary) } }),
		]
		for (const make of pages) {
			const { C, props } = make()
			const live = render(C as typeof ItemPage, props as never)
			await tick()
			let id = 'a'
			for (let step = 0; step < 32; step++) {
				const what = rnd(16)
				if (what === 0) source.undo()
				else if (what === 1) source.redo()
				else if (what === 2) await live.rerender({ id: (id = ids[rnd(3)]) })
				else if (what === 3) names[`thing:${1 + rnd(2)}`] = `Name ${step}`
				else if (what === 4) source.updateField?.('n', { name: `N${rnd(3)}`, unit: ['km', 'kg', undefined][rnd(3)] })
				else if (what === 5) source.updateField?.('one', { options: OPTIONS.slice(rnd(3)) })
				else {
					const field = Object.keys(VALUES)[rnd(10)]
					source.write([{ row: ids[rnd(3)], field, value: pick(field) }], 'Edit')
				}
				flushSync()
				await tick()
				if (step % 4) continue
				const fresh = render(C as typeof ItemPage, { ...props, id, ...('fields' in props && { fields: props.fields }) } as never)
				await tick()
				expect(shown(live.container), `step ${step}`).toEqual(shown(fresh.container))
				fresh.unmount()
			}
			live.unmount()
		}
	})

it('works out one property when one is written, and none for the title', async () => {
	const asked: string[] = []
	const kinds = fieldKinds([{ id: 'loud', type: 'text', label: 'Loud', def: { format: (v: Value, f: Field) => (asked.push(f.id), String(v ?? '').toUpperCase()) } }])
	const loud = (id: string): Field => ({ id, name: id, type: 'text', kind: 'loud' })
	const source = new MemorySource([{ id: 'name', name: 'Name', type: 'text', primary: true }, loud('x'), loud('y'), loud('z')], [{ id: 'a', values: { name: 'Alpha', x: 'one', y: 'two', z: 'three' } }], { raw: true, kinds })
	const view = $state(makeView(source.fields, { kind: 'table' }))
	const vm = new ViewModel(source, view)
	const { container } = render(ItemPage, { vm, id: 'a', as: 'side' } as never)
	await tick()
	const text = (f: string) => container.querySelector(`[data-field="${f}"]`)!.textContent
	expect(text('y')).toContain('TWO')
	asked.length = 0
	source.write([{ row: 'a', field: 'name', value: 'Alpha 2' }], 'Edit')
	await tick()
	expect(asked).toEqual([])
	source.write([{ row: 'a', field: 'y', value: 'new' }], 'Edit')
	await tick()
	expect(text('y')).toContain('NEW')
	expect(new Set(asked)).toEqual(new Set(['y']))
})

it('keeps the lines, and the list, until something in them changes', () => {
	const make = (word: string) => {
		const kinds = fieldKinds([{ id: 'said', type: 'text', label: 'Said', def: { format: (v: Value) => `${word} ${v}` } }])
		const source = new MemorySource([{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'x', name: 'X', type: 'text', kind: 'said' }, { id: 'tags', name: 'Tags', type: 'multi', options: OPTIONS }], ['a', 'b'].map((id) => ({ id, values: { name: id, x: 'same', tags: ['one'] } })), { kinds })
		return new ViewModel(source, makeView(source.fields, { kind: 'table' }))
	}
	let vm = make('First')
	let id = 'a'
	const read = propLines(() => vm, () => id)
	const x = () => read(vm.source.fields.slice(1, 2))
	const one = x()
	expect(x()).toBe(one)
	expect(one[0].copy).toBe('First same')
	// The next row's reads the same.
	id = 'b'
	expect(x()).toBe(one)
	vm = make('Second')
	expect(x()[0].copy).toBe('Second same')
	// The same source, given other kinds.
	const two = x()
	expect(x()).toBe(two)
	;(vm.source as MemorySource).kinds = make('Third').source.kinds
	expect(x()).not.toBe(two)
	expect(x()[0].copy).toBe('Third same')
	// And one kind replaced in place.
	const three = x()
	vm.source.kinds!.add({ id: 'said', type: 'text', label: 'Said', def: { format: (v: Value) => `Fourth ${v}` } })
	expect(x()).not.toBe(three)
	expect(x()[0].copy).toBe('Fourth same')
	// A list may have been changed in place, so its line is always a new one.
	const tags = () => read(vm.source.fields.slice(2))
	expect(tags()[0]).not.toBe(tags()[0])
})
