// After any writes a table shows what one made from the same rows shows, and so it does when the app
// changes what a value is drawn with (its options, its kind's format) without changing the value.
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { FieldKinds, makeView } from '../core'
import type { DataSource, Field, Value } from '../core/model'
import { loadAll } from '../load-all'
import { resetKitHost } from '@parasolui/ui/host'

vi.setConfig({ testTimeout: 30_000 })
beforeAll(loadAll)
afterEach(() => (cleanup(), resetKitHost()))

const OPTIONS = ['One', 'Two', 'Three'].map((label) => ({ id: label.toLowerCase(), label }))
const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'done', name: 'Done', type: 'checkbox' },
	{ id: 'on', name: 'On', type: 'date' },
	{ id: 'one', name: 'One', type: 'choice', options: OPTIONS },
	{ id: 'tags', name: 'Tags', type: 'multi', options: OPTIONS },
	{ id: 'said', name: 'Said', type: 'text', formula: '{Name} {N}' },
]
function table(source: MemorySource) {
	const view = $state(makeView(source.fields, { kind: 'table' }))
	const { container } = render(ViewHost, { source, view })
	return container
}
/** What each cell shows, without the ids each mount makes of its own or the order classes went on. */
const shown = (el: HTMLElement) =>
	[...el.querySelectorAll<HTMLElement>('[data-cell]')].map((c) => `${c.dataset.row} ${c.dataset.field} ${c.dataset.origin} ${[...c.classList].sort().join(' ')} ${c.innerHTML.replace(/<!--.*?-->/g, '').replace(/ (id|for|aria-describedby|aria-labelledby)="[^"]*"/g, '')}`)

it('shows what a new table does, after any writes and undos', async () => {
	let seed = 11
	const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
	const VALUES: Record<string, Value[]> = {
		name: ['', 'Alpha', 'Bravo', 'é', '\u{1F469}‍\u{1F680}', null],
		n: [null, 0, -0, NaN, 3, 3, 1e21, 'text'],
		done: [true, false, null],
		on: [null, '2026-03-01', '2026-03-01T09:30', 'soon'],
		one: [null, 'one', 'two', 'gone'],
		tags: [null, [], ['one'], ['one'], ['one', 'three'], ['gone']],
		said: ['typed', 'typed', null, ''],
	}
	const pick = (field: string) => structuredClone(VALUES[field][rnd(VALUES[field].length)])
	const rows = ['a', 'b', 'c'].map((id) => ({ id, values: Object.fromEntries(FIELDS.slice(0, 6).map((f) => [f.id, pick(f.id)])) }))
	for (const raw of [true, false]) {
		const source = new MemorySource(structuredClone(FIELDS), structuredClone(rows), { raw })
		const live = table(source)
		await tick()
		for (let step = 0; step < 30; step++) {
			const field = FIELDS[rnd(FIELDS.length)].id
			const what = rnd(12)
			if (what === 0) source.undo()
			else if (what === 1) source.redo()
			else source.write([{ row: ['a', 'b', 'c'][rnd(3)], field, value: pick(field) }], 'Edit')
			flushSync()
			await tick()
			if (step % 5) continue
			const now = shown(live)
			const fresh = table(source)
			await tick()
			expect(now, `raw ${raw} step ${step}`).toEqual(shown(fresh))
			fresh.remove()
		}
		cleanup()
	}
})

it('draws again a value its source changed in place', async () => {
	// A source of an app's own, that keeps one object for a value and tells its readers it changed.
	let version = $state(0)
	const note = { rich: [[{ text: 'before' }]] }
	const source = new MemorySource(structuredClone(FIELDS), [{ id: 'a', values: { name: 'Alpha' } }], { raw: true })
	const cell = source.cell.bind(source)
	source.cell = (row, field) => (void version, field === 'said' ? { value: note as unknown as Value, origin: 'typed' } : cell(row, field))
	const live = table(source)
	await tick()
	const text = () => live.querySelector('[data-cell][data-field="said"]')!.textContent
	expect(text()).toContain('before')
	note.rich = [[{ text: 'after' }]]
	version++
	await tick()
	expect(text()).toContain('after')
})

for (const kind of ['table', 'gallery'] as const)
	it(`draws the values again when the app says something changed, the same or not (${kind})`, async () => {
		// An app's own source and a kind whose format reads the app's own numbers: both change, no value does.
		let version = $state(0)
		let rate = 2
		const fields: Field[] = [
			{ id: 'name', name: 'Name', type: 'text', primary: true },
			{ id: 'n', name: 'N', type: 'number', kind: 'money' },
			{ id: 'one', name: 'One', type: 'choice', options: structuredClone(OPTIONS) },
		]
		const values: Record<string, Value> = { name: 'Alpha', n: 5, one: 'one' }
		const kinds = new FieldKinds([{ id: 'money', type: 'number', label: 'Money', def: { format: (v) => `${Number(v) * rate} coins` } }])
		const source: DataSource = { reactive: true, kinds, can: {}, fields, get rows() { return (void version, ['a']) }, cell: (_, field) => (void version, { value: values[field], origin: 'typed' }), write: () => {}, writeText: () => {} }
		const view = $state(makeView(fields, { kind }))
		const { container } = render(ViewHost, { source, view })
		await tick()
		expect(container.textContent).toContain('10 coins')
		expect(container.textContent).toContain('One')
		rate = 3
		fields[2].options![0].label = 'First'
		version++
		await tick()
		expect(container.textContent).toContain('15 coins')
		expect(container.textContent).toContain('First')
	})

it('draws one value when one is written', async () => {
	const source = new MemorySource(structuredClone(FIELDS), [{ id: 'a', values: { name: 'Alpha', n: 1, one: 'one' } }], { raw: true })
	const live = table(source)
	await tick()
	const changed = new Set<string>()
	const seen = new MutationObserver((list) => list.forEach((m) => changed.add((m.target instanceof Element ? m.target : m.target.parentElement)?.closest<HTMLElement>('[data-cell]')?.dataset.field ?? '')))
	seen.observe(live, { subtree: true, childList: true, characterData: true, attributes: true })
	source.write([{ row: 'a', field: 'n', value: 2 }], 'Edit')
	await tick()
	seen.takeRecords().forEach((m) => changed.add((m.target instanceof Element ? m.target : m.target.parentElement)?.closest<HTMLElement>('[data-cell]')?.dataset.field ?? ''))
	// The number, and the formula that reads it.
	expect([...changed].filter((f) => f !== '').sort()).toEqual(['n', 'said'])
	expect(live.querySelector('[data-cell][data-field="said"]')!.textContent).toContain('Alpha 2')
})
