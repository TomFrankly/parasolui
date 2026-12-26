// Under a finger (a coarse pointer) a tap on a value in a list row or on a card opens the row, as a
// tap anywhere on it does: the value isn't a button of its own. A row that opens nothing keeps its
// values to tap.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'

// Before the view model's module reads it.
vi.hoisted(() => {
	window.matchMedia = ((query: string) => ({ matches: query === '(pointer: coarse)', media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia
})

import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { groupBy, makeView, type Field, type ViewKind } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'done', name: 'Done', type: 'checkbox' },
	{ id: 'stage', name: 'Stage', type: 'choice', options: [{ id: 'todo', label: 'To do' }, { id: 'live', label: 'Live' }] },
]

function show(kind: ViewKind, props: Record<string, unknown> = {}) {
	const source = new MemorySource(structuredClone(FIELDS), [{ id: 'a', values: { name: 'Alpha', done: true, stage: 'todo' } }])
	const view = makeView(source.fields, { kind })
	if (kind === 'board') groupBy(view, source.fields.find((f) => f.id === 'stage')!)
	const opened: string[] = []
	render(ViewHost, { source, view, onopen: (id: string) => opened.push(id), ...props })
	return { source, opened }
}
const done = async () => (await screen.findAllByTestId(/^(list-item|card)$/))[0].querySelector<HTMLElement>('[data-field="done"]')!
async function tap(el: Element) {
	await fireEvent(el, new MouseEvent('pointerdown', { button: 0, bubbles: true, cancelable: true }))
	await fireEvent(window, new MouseEvent('pointerup', { button: 0, bubbles: true }))
}

describe('a tap on a value under a finger', () => {
	for (const kind of ['list', 'board', 'gallery'] as const) {
		it(`${kind}: opens the row and changes nothing`, async () => {
			const { source, opened } = show(kind)
			const box = await done()
			expect(box.closest('[data-row-id]')!.querySelector('[data-set-field]')).toBeNull()
			await tap(box)
			expect(opened).toEqual(['a'])
			expect(source.cell('a', 'done').value).toBe(true)
		})

		it(`${kind}: with no row to open, sets the value`, async () => {
			const { source, opened } = show(kind, { open: false })
			const box = await done()
			await tap(box.matches('[data-set-field]') ? box : box.querySelector('[data-set-field]')!)
			expect(opened).toEqual([])
			expect(source.cell('a', 'done').value).not.toBe(true)
		})
	}
})
