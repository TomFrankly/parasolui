// A mail list's rows (ListRows.headline, .asideDate) and a list in a centered column under the app's heading (.column, ViewHost `heading`).
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field, type ListRows } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll, 60_000)
afterEach(cleanup)

const FIELDS: Field[] = [
	{ id: 'subject', name: 'Subject', type: 'text', primary: true },
	{ id: 'from', name: 'From', type: 'text', plain: true },
	{ id: 'tag', name: 'Tag', type: 'text', plain: true },
	{ id: 'when', name: 'When', type: 'date' },
]
const pad = (n: number) => String(n).padStart(2, '0')
const tenMinutesAgo = () => {
	const d = new Date(Date.now() - 10 * 60_000)
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const src = () => new MemorySource(structuredClone(FIELDS), [{ id: 'a', values: { subject: 'Broken link', from: 'Ada', tag: 'Urgent', when: tenMinutesAgo() } }])
const show = (s: MemorySource, list: ListRows) => makeView(s.fields, { kind: 'list', list })

describe('a list row that leads with a property', () => {
	it('puts it on the first line with the values and the age, and the title under it', async () => {
		const s = src()
		render(ViewHost, { source: s, view: show(s, { headline: 'from', aside: 'when', asideDate: 'age', lines: 2 }) })
		const row = await screen.findByTestId('list-item')
		const first = row.querySelector('.parasol-list-item-line')!
		expect(first).toHaveTextContent(/^Ada Tag: Urgent 1[01]m$/)
		expect(row.querySelector('.parasol-list-item-sub')).toHaveTextContent('Broken link')
		expect(row.textContent!.match(/Ada/g)).toHaveLength(1)
	})
})

describe('a list under a heading', () => {
	const heading = createRawSnippet(() => ({ render: () => '<h2>Today</h2>' }))
	it('scrolls the heading with the rows, with no line under the toolbar', async () => {
		const s = src()
		render(ViewHost, { source: s, view: show(s, { column: true }), heading })
		const list = await screen.findByTestId('list')
		expect(list).toContainElement(screen.getByRole('heading', { name: 'Today' }))
		expect(list).toHaveClass('column')
		expect(screen.getByTestId('toolbar')).toHaveAttribute('data-bare')
	})
	it('keeps the line without one', async () => {
		const s = src()
		render(ViewHost, { source: s, view: show(s, {}) })
		await screen.findByTestId('list')
		expect(screen.getByTestId('toolbar')).not.toHaveAttribute('data-bare')
	})
})
