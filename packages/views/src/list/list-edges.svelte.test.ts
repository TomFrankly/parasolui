// Where a list's rows, New and headline properties sit. jsdom lays nothing out, so the edges are read
// from the styles; apps/catalog/tests/layouts.spec.ts measures them.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field, type ViewConfig } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)

const css = readFileSync(resolve(__dirname, 'List.svelte'), 'utf8')
const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'when', name: 'When', type: 'date' },
	{ id: 'done', name: 'Done', type: 'checkbox' },
]
function show(list: ViewConfig['list']) {
	const view = $state(makeView(FIELDS, { kind: 'list', list }))
	render(ViewHost, { source: new MemorySource(structuredClone(FIELDS), [{ id: 'a', values: { name: 'Alpha', when: '2026-01-05', done: false } }]), view })
	return document.querySelector('.dv-list')!
}

describe('a list’s edges', () => {
	it('put what a row shows on the page’s gutter, its fill a row’s padding outside it, at every width', () => {
		expect(css).toMatch(/--dv-row-inset: var\(--parasol-space-2\);/)
		expect(css).toMatch(/--dv-side-min: calc\(var\(--parasol-gutter\) - var\(--dv-row-inset\)\);/)
		expect(css).not.toMatch(/\[data-phone\]\) \.dv-list \{[^}]*--dv-side-min/)
	})
	it('start New where the rows do, its label at the titles when there are checkboxes', () => {
		expect(css).toMatch(/\.dv-new\.dv-new\) \{[^}]*padding-inline: calc\(var\(--dv-row-start\) \+ var\(--dv-new-in, 0px\) - 1px\)/)
		expect(show({ check: 'done' } as ViewConfig['list'])).toHaveClass('ticked')
		cleanup()
		expect(show({})).not.toHaveClass('ticked')
	})

	it('hang a column’s sub-item toggles in the margin, so the boxes and titles stay under the heading', () => {
		const rows = [{ id: 'a', values: { name: 'Alpha' } }, { id: 'b', values: { name: 'Beta', up: 'row:a' } }]
		const fields: Field[] = [...FIELDS, { id: 'up', name: 'Parent', type: 'ref' }]
		const list = (column: boolean, only = rows) => {
			cleanup()
			const view = $state(makeView(fields, { kind: 'list', list: { column }, subitems: { field: 'up' } }))
			render(ViewHost, { source: new MemorySource(structuredClone(fields), structuredClone(only)), view })
			return document.querySelector('.dv-list')!
		}
		expect(list(true)).toHaveClass('hangs', 'nests')
		// The margin is kept with no sub-items, so nothing shifts when a row gets one.
		expect(list(true, rows.slice(0, 1))).toHaveClass('hangs')
		expect(document.querySelector('.dv-list')).not.toHaveClass('nests')
		expect(list(false)).not.toHaveClass('hangs')
	})
})
