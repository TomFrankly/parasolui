// A table over any source draws every row a scroll brings into view in that scroll's own frame, and
// draws only a few of them full there (the rest as text, filled in over the next frames), so a fast
// scroll never waits on a screenful of chips and buttons. A row waiting its turn is as tall as its
// full row, and what doesn't come from a scroll (the first draw, a sort, a filter) is drawn full at once.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { CalculatedSource } from '../sources/calculated.svelte'
import { PagedSource } from '../sources/paged.svelte'
import { QuerySource } from '../sources/query.svelte'
import { answerFromSource, answerPage, makeView, type DataSource, type Field } from '../core'
import { readDrawn } from '../parts/stuck-group'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)
vi.setConfig({ testTimeout: 20_000 })

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'n', name: 'N', type: 'number' },
	{ id: 'kind', name: 'Kind', type: 'text' },
]
/** How many lines row i's wrapped name takes. */
const linesOf = (i: number) => 1 + (i % 3)
const ROWS = Array.from({ length: 2000 }, (_, i) => ({ id: `r${i}`, values: { name: [`row ${i}`, ...Array(linesOf(i) - 1).fill('more')].join('\n'), n: i, kind: i < 1000 ? 'a' : 'b' } }))
const data = () => new MemorySource(structuredClone(FIELDS), structuredClone(ROWS), { raw: true })

/** Every kind of source a table can show, and how a view over it is set up. `held`: every row is in memory. */
const SOURCES: { name: string; make: () => DataSource; group?: string; held: boolean }[] = [
	{ name: 'a memory source', make: data, held: true },
	{ name: 'a memory source, grouped', make: data, group: 'kind', held: true },
	{ name: 'a calculated source', make: () => new CalculatedSource(structuredClone(FIELDS), structuredClone(ROWS)), held: true },
	{ name: 'a paged source', make: () => new PagedSource(structuredClone(FIELDS), (req) => Promise.resolve(answerPage(data(), req)), { pageSize: 100 }), held: false },
	{ name: 'a query source', make: () => new QuerySource('x', structuredClone(FIELDS), { query: async (req) => answerFromSource(data(), req) }, { pageSize: 100 }), held: false },
]

const settle = async () => {
	for (let i = 0; i < 10; i++) await Promise.resolve()
	flushSync()
}
const frame = () => new Promise((done) => requestAnimationFrame(() => done(undefined)))
const rowsDrawn = (table: HTMLElement) => [...table.querySelectorAll<HTMLElement>('[role="row"][data-row-id]')]
/** The most rows a scroll's own frame may draw full. */
const FEW = 3
const isLight = (row: HTMLElement) => row.dataset.testid === 'light-row'
const isPending = (row: HTMLElement) => row.dataset.testid === 'pending-row'
const lightRows = (table: HTMLElement) => rowsDrawn(table).filter(isLight)

/** Scrolls the table's scroller to `top` in one step, and draws that scroll's frame. */
function scrollTo(table: HTMLElement, top: number) {
	const scroller = table.querySelector<HTMLElement>('.dv-scroll')!
	scroller.scrollTop = top
	scroller.dispatchEvent(new Event('scroll'))
	flushSync()
}
/** Waits until every row drawn has its data and is drawn full. */
const allFull = (table: HTMLElement) =>
	vi.waitFor(
		async () => {
			await settle()
			const rows = rowsDrawn(table)
			expect(rows.length).toBeGreaterThan(0)
			expect(rows.filter((r) => isLight(r) || isPending(r))).toHaveLength(0)
		},
		{ timeout: 10_000 },
	)

/**
 * jsdom lays nothing out: a full row reports, to the row window's ResizeObserver, the height its
 * wrapped name would take (one row height a line), when `measureRows` is called.
 */
const LINE = 35
const watched = new Map<Element, { report: ResizeObserverCallback; observer: ResizeObserver }>()
class LinesObserver {
	#report: ResizeObserverCallback
	constructor(report: ResizeObserverCallback) {
		this.#report = report
	}
	observe(el: Element) {
		watched.set(el, { report: this.#report, observer: this as unknown as ResizeObserver })
	}
	unobserve(el: Element) {
		watched.delete(el)
	}
	disconnect() {
		for (const [el, w] of watched) if (w.observer === (this as unknown as ResizeObserver)) watched.delete(el)
	}
}
const heightOf = (id: string) => LINE * linesOf(Number(id.slice(1)))
function measureRows() {
	for (const [el, { report, observer }] of watched) {
		if (!el.isConnected || !(el instanceof HTMLElement) || !el.dataset.rowId || isLight(el)) continue
		report([{ target: el, borderBoxSize: [{ blockSize: heightOf(el.dataset.rowId), inlineSize: 0 }] } as unknown as ResizeObserverEntry], observer)
	}
}

async function show(make: () => DataSource, group?: string) {
	const source = make()
	const view = $state(makeView(source.fields, { kind: 'table' }))
	if (group) view.group = { field: group, collapsed: [] }
	render(ViewHost, { source, view })
	return { view, table: await screen.findByTestId('table') }
}

describe('a fast scroll in a table', () => {
	beforeEach(() => vi.stubGlobal('ResizeObserver', LinesObserver))
	afterEach(() => (vi.unstubAllGlobals(), watched.clear()))

	for (const { name, make, group } of SOURCES) {
		it(`over ${name} draws every row coming into view in its frame, only a few of them full, each as tall as it will be`, async () => {
			const { table } = await show(make, group)
			await allFull(table)
			measureRows()
			await frame()
			// Far enough down that none of the rows at the top stay drawn, then back in one step.
			scrollTo(table, 6000)
			await allFull(table)
			measureRows()
			await frame()
			const before = new Set(rowsDrawn(table).map((r) => r.dataset.rowId))
			scrollTo(table, 0)

			const rows = rowsDrawn(table)
			const fresh = rows.filter((r) => !before.has(r.dataset.rowId))
			expect(fresh.length).toBeGreaterThan(10)
			for (const row of fresh) {
				expect(isPending(row)).toBe(false)
				expect(row.querySelector('[data-field="name"]')).toHaveTextContent(/^row \d+/)
				// Drawn full once already: as tall as it was then, so filling it in moves nothing.
				if (isLight(row)) expect(row.style.height).toBe(`${heightOf(row.dataset.rowId!)}px`)
			}
			// The held group heading finds every row drawn, light or full.
			expect(readDrawn(table.querySelector<HTMLElement>('.dv-body')!).filter((d) => !d.head)).toHaveLength(rows.length)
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

describe('a table with every row held', () => {
	for (const { name, make, group } of SOURCES.filter((s) => s.held)) {
		it(`over ${name} draws every row full in the first frame of its first draw, a sort and a filter`, async () => {
			const { view, table } = await show(make, group)
			expect(rowsDrawn(table).length).toBeGreaterThan(10)
			expect(lightRows(table)).toHaveLength(0)
			view.sorts = [{ field: 'n', dir: 'desc' }]
			flushSync()
			expect(lightRows(table)).toHaveLength(0)
			view.filters = [{ id: 'f', field: 'n', op: '<', value: 1500 }]
			flushSync()
			expect(lightRows(table)).toHaveLength(0)
		})

		it(`over ${name} draws every row full when a filter leaves the list shorter than where it was scrolled to`, async () => {
			const { view, table } = await show(make, group)
			await allFull(table)
			scrollTo(table, 6000)
			await allFull(table)
			view.filters = [{ id: 'f', field: 'n', op: '<', value: 160 }]
			flushSync()
			// The browser moves the scroll position back inside the shorter list; jsdom doesn't, so the test does.
			scrollTo(table, 160 * LINE - 400)
			expect(lightRows(table)).toHaveLength(0)
		})
	}
})
