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
import type { CellData, DataSource, Field, SourceChange, Value } from '../core/model'
import { tracked } from '../tracked.svelte'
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

/** A store with no Svelte state in it: its objects are changed in place, then it says so. */
class PlainStore implements DataSource {
	fields = structuredClone(FIELDS.filter((f) => f.id !== 'said' && f.id !== 'calc')).concat({ id: 'loud', name: 'Loud', type: 'text', kind: 'loud' })
	rows = ['a', 'b']
	can = { edit: true }
	suffix = '!'
	kinds = fieldKinds([{ id: 'loud', type: 'text', label: 'Loud', def: { format: (v: Value) => `${v}${this.suffix}` } }])
	cells: Record<string, CellData> = {}
	#listeners = new Set<(c: SourceChange) => void>()
	/** The same object each time, as the store keeps it. */
	cell = (row: string, field: string) => (this.cells[`${row} ${field}`] ??= { value: null, origin: 'typed' })
	write() {}
	writeText() {}
	subscribe(l: (c: SourceChange) => void) {
		this.#listeners.add(l)
		return (): void => void this.#listeners.delete(l)
	}
	changed() {
		for (const l of this.#listeners) l({ outside: true })
	}
}

it('shows what a new page does when a plain store changes its own objects in place', async () => {
	let seed = 5
	const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
	const store = new PlainStore()
	const names: Record<string, string> = { 'thing:1': 'First', 'thing:2': 'Second' }
	setRefResolver({ resolve: (id) => (id in names ? { name: names[id], kind: 'thing' } : null) })
	const field = (id: string) => store.fields.find((f) => f.id === id)!
	const set = (id: string) => (store.cell('a', id).value = structuredClone(VALUES[id][rnd(VALUES[id].length)]))
	for (const id of Object.keys(VALUES)) if (id !== 'said') set(id)
	store.cell('a', 'loud').value = 'hey'
	store.cell('a', 'one').value = 'one'
	const source = tracked(store)
	const vm = new ViewModel(source, makeView(source.fields, { kind: 'table' }))
	const live = render(ItemPage, { vm, id: 'a', as: 'side' } as never)
	await tick()
	const changes = [
		(n: number) => (field('one').options![rnd(3)].label = `Option ${n}`),
		() => (field('one').options![rnd(3)].hue = (['red', 'blue', 'green'] as const)[rnd(3)]),
		(n: number) => (field('tags').options![rnd(3)].label = `Tag ${n}`),
		() => (field('n').unit = ['km', 'kg', undefined][rnd(3)]),
		() => (field('n').decimals = [undefined, 0, 2][rnd(3)]),
		() => (field('on').dateFormat = (['hide-year', undefined] as const)[rnd(2)]),
		() => (field('site').emptyText = ['None', undefined][rnd(2)]),
		(n: number) => (field('done').name = `Done ${n}`),
		(n: number) => (names[`thing:${1 + rnd(2)}`] = `Name ${n}`),
		(n: number) => (store.suffix = '?'.repeat(1 + (n % 3))),
		() => set('one'),
		() => set('tags'),
		() => set(['n', 'on', 'site', 'link', 'links', 'done'][rnd(6)]),
	]
	for (let step = 0; step < 40; step++) {
		changes[step % changes.length](step)
		store.changed()
		flushSync()
		await tick()
		const fresh = render(ItemPage, { vm, id: 'a', as: 'side' } as never)
		await tick()
		expect(shown(live.container), `step ${step}`).toEqual(shown(fresh.container))
		fresh.unmount()
	}
})

it('keeps every other line when one is written, and all of them for the title', () => {
	const source = new MemorySource(structuredClone(FIELDS.slice(0, 5)), [{ id: 'a', values: { name: 'Alpha', n: 3, done: true, on: '2026-03-01', one: 'two' } }], { raw: true })
	const vm = new ViewModel(source, makeView(source.fields, { kind: 'table' }))
	const read = propLines(() => vm, () => 'a')
	const lines = () => read(vm.source.fields.slice(1))
	const first = lines()
	expect(first.map((l) => l.copy)).toEqual(['3 km', '', expect.any(String), 'Two'])
	source.write([{ row: 'a', field: 'name', value: 'Alpha 2' }], 'Edit')
	expect(lines()).toBe(first)
	source.write([{ row: 'a', field: 'n', value: 4 }], 'Edit')
	expect(lines().map((l, i) => l === first[i])).toEqual([false, true, true, true])
	expect(lines()[0].copy).toBe('4 km')
})

it('keeps no line it can’t know: a list, a link, a picture, a kind of the app’s own', () => {
	const kinds = fieldKinds([{ id: 'said', type: 'text', label: 'Said', def: { format: (v: Value) => `Said ${v}` } }])
	const fields: Field[] = [
		{ id: 'x', name: 'X', type: 'text' },
		{ id: 'tags', name: 'Tags', type: 'multi', options: OPTIONS },
		{ id: 'link', name: 'Link', type: 'ref' },
		{ id: 'pic', name: 'Pic', type: 'image' },
		{ id: 'said', name: 'Said', type: 'text', kind: 'said' },
	]
	const values = { x: 'same', tags: ['one'], link: 'thing:1', pic: 'a.png', said: 'same' }
	const make = () => new ViewModel(new MemorySource(fields, ['a', 'b'].map((id) => ({ id, values })), { kinds }), makeView(fields, { kind: 'table' }))
	let vm = make()
	let id = 'a'
	const read = propLines(() => vm, () => id)
	const kept = () => {
		const before = read(vm.source.fields)
		return (then?: () => void) => (then?.(), read(vm.source.fields).map((l, i) => l === before[i]))
	}
	expect(kept()()).toEqual([true, false, false, false, false])
	// The next row's reads the same; another view's is made again.
	expect(kept()(() => void (id = 'b'))[0]).toBe(true)
	expect(kept()(() => void (vm = make()))[0]).toBe(false)
})

it('draws a line again when what may be done with it changes', () => {
	const source = new MemorySource(structuredClone(FIELDS.slice(0, 5)), [{ id: 'a', values: { name: 'Alpha', n: 3, done: true, on: '2026-03-01', one: 'two' } }])
	const vm = new ViewModel(source, makeView(source.fields, { kind: 'table' }))
	const read = propLines(() => vm, () => 'a')
	const lines = () => read(vm.source.fields.slice(1))
	const all = source.can
	let before = lines()
	for (const can of [{ ...all, edit: false }, all, { ...all, editFields: false }, all]) {
		source.can = can
		const now = lines()
		expect(now.some((l, i) => l === before[i])).toBe(false)
		expect(lines()).toBe(now)
		before = now
	}
	// An option's own name, changed in place.
	source.fields[4].options![1].label = 'Renamed'
	expect(lines().map((l, i) => l === before[i])).toEqual([true, true, true, false])
})
