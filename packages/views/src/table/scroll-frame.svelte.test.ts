// A table over any source draws every row a scroll brings into view in that scroll's own frame, and
// draws only a few of them full there (the rest as text, filled in over the next frames), so a fast
// scroll never waits on a screenful of chips and buttons.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { CalculatedSource } from '../sources/calculated.svelte'
import { PagedSource } from '../sources/paged.svelte'
import { QuerySource } from '../sources/query.svelte'
import { answerFromSource, answerPage, makeView, type DataSource, type Field } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)
vi.setConfig({ testTimeout: 20_000 })

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'kind', name: 'Kind', type: 'text' },
]
const ROWS = Array.from({ length: 2000 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, n: i, kind: i < 1000 ? 'a' : 'b' } }))
const data = () => new MemorySource(structuredClone(FIELDS), structuredClone(ROWS), { raw: true })

/** Every kind of source a table can show, and how a view over it is set up. */
const SOURCES: { name: string; make: () => DataSource; group?: string }[] = [
	{ name: 'a memory source', make: data },
	{ name: 'a memory source, grouped', make: data, group: 'kind' },
	{ name: 'a calculated source', make: () => new CalculatedSource(structuredClone(FIELDS), structuredClone(ROWS)) },
	{ name: 'a paged source', make: () => new PagedSource(structuredClone(FIELDS), (req) => Promise.resolve(answerPage(data(), req)), { pageSize: 100 }) },
	{ name: 'a query source', make: () => new QuerySource('x', structuredClone(FIELDS), { query: async (req) => answerFromSource(data(), req) }, { pageSize: 100 }) },
]

const settle = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve()
	flushSync()
}
const rowsDrawn = (table: HTMLElement) => [...table.querySelectorAll<HTMLElement>('[role="row"][data-row-id]')]
/** The most rows a scroll's own frame may draw full. */
const FEW = 3
const isLight = (row: HTMLElement) => row.dataset.testid === 'light-row'
const isPending = (row: HTMLElement) => row.dataset.testid === 'pending-row'

/** Scrolls the table's scroller to `top` in one step, and draws that scroll's frame. */
function scrollTo(table: HTMLElement, top: number) {
	const scroller = table.querySelector<HTMLElement>('.dv-scroll')!
	scroller.scrollTop = top
	scroller.dispatchEvent(new Event('scroll'))
	flushSync()
}
/** Waits until every row drawn has its data and is drawn full. */
const allFull = (table: HTMLElement) =>
	vi.waitFor(async () => {
		await settle()
		const rows = rowsDrawn(table)
		expect(rows.length).toBeGreaterThan(0)
		expect(rows.filter((r) => isLight(r) || isPending(r))).toHaveLength(0)
	}, { timeout: 10_000 })

describe('a fast scroll in a table', () => {
	for (const { name, make, group } of SOURCES) {
		it(`over ${name} draws every row coming into view in its frame, only a few of them full`, async () => {
			const source = make()
			const view = $state(makeView(source.fields, { kind: 'table' }))
			if (group) view.group = { field: group, collapsed: [] }
			render(ViewHost, { source, view })
			const table = await screen.findByTestId('table')
			await allFull(table)
			// Far enough down that none of the rows at the top stay drawn, then back in one step.
			scrollTo(table, 6000)
			await allFull(table)
			const before = new Set(rowsDrawn(table).map((r) => r.dataset.rowId))
			scrollTo(table, 0)

			const rows = rowsDrawn(table)
			const fresh = rows.filter((r) => !before.has(r.dataset.rowId))
			expect(fresh.length).toBeGreaterThan(10)
			for (const row of fresh) {
				expect(isPending(row)).toBe(false)
				expect(row.querySelector('[data-field="name"]')).toHaveTextContent(/^row \d+$/)
			}
			const drawnFull = () => rowsDrawn(table).filter((r) => !before.has(r.dataset.rowId) && !isLight(r)).length
			expect(drawnFull()).toBeLessThanOrEqual(FEW)
			// Something else changing before they're filled in (a light row's cell focused) draws only that row full.
			const light = fresh.filter(isLight)
			const target = light[light.length >> 1]
			const cell = target.querySelector<HTMLElement>('[data-field="name"]')!
			// jsdom has no hit testing: the press lands on this cell.
			document.elementFromPoint = () => cell
			cell.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }))
			flushSync()
			expect(isLight(table.querySelector<HTMLElement>(`[role="row"][data-row-id="${target.dataset.rowId}"]`)!)).toBe(false)
			expect(drawnFull()).toBeLessThanOrEqual(FEW + 1)
			// The rest are drawn full over the next frames.
			await allFull(table)
		})
	}
})
