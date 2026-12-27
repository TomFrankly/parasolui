// A search that matched nothing shows its message and Clear search, and no New row: a row added
// there wouldn't match either. A view its filters alone emptied keeps New.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field, type ViewKind } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
]
const ROWS = ['Apple tree', 'Bean bed'].map((name, i) => ({ id: `r${i}`, values: { name, n: i } }))
function show(kind: ViewKind, how: 'search' | 'filter') {
	const view = $state(makeView(FIELDS, { kind }))
	if (how === 'search') view.search = 'zzzz'
	else view.filters = [{ id: 'f1', field: 'name', op: 'contains', value: 'zzzz' }]
	render(ViewHost, { source: new MemorySource(structuredClone(FIELDS), structuredClone(ROWS)), view })
}
const NEW: [ViewKind, string][] = [
	['table', '.dv-newrow'],
	['list', '[data-testid=list-new]'],
]

describe('a view with no matches', () => {
	for (const [kind, add] of NEW) {
		it(`${kind}: a search has no New row, and Clear search brings it back`, async () => {
			show(kind, 'search')
			expect(screen.getByTestId('no-matches')).toHaveTextContent('No results for “zzzz”')
			expect(document.querySelector(add)).toBeNull()
			await fireEvent.click(screen.getByTestId('no-matches-clear-search'))
			expect(document.querySelector(add)).not.toBeNull()
		})
		it(`${kind}: filters alone keep New, after the message`, () => {
			show(kind, 'filter')
			const said = screen.getByTestId('no-matches')
			expect(said.compareDocumentPosition(document.querySelector(add)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
		})
	}
})
