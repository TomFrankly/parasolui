// A checkbox row in the block menu and the table menu turns something on or off and leaves the menu
// open, focus on the row, showing the new state (design rule 80). Rows that pick or do one thing close it.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import type { EditorView } from 'prosemirror-view'
import BlockMenu from './BlockMenu.svelte'
import TableMenu from './TableMenu.svelte'
import { hasHeaderRow } from '../extensions/table'
import { axisSelection } from '../extensions/table/commands'
import { callout, doc, editorWith, p, table, td, th, tr } from '../testing'

afterEach(cleanup)

const checked = (row: HTMLElement) => row.getAttribute('aria-checked')
const frame = () => new Promise((r) => requestAnimationFrame(r))
/**
 * Waits for a menu to finish opening. Its focus scope mounts twice, so focus can go into the menu, out
 * to the page and back in; a row picked before that loses focus to it. Done once focus has stayed on one
 * element in the menu for three frames in a row (counted, so a slow machine only makes it wait longer).
 */
async function settled(menu: string) {
	await vi.waitFor(
		async () => {
			const at = document.activeElement
			for (let i = 0; i < 3; i++) {
				expect(screen.getByTestId(menu).contains(at)).toBe(true)
				await frame()
				expect(document.activeElement).toBe(at)
			}
		},
		{ timeout: 4000 },
	)
}
/** Picks a row by key, as focus on it does, and lets the menu close if it's going to. */
async function pick(row: HTMLElement) {
	row.focus()
	await fireEvent.keyDown(row, { key: 'Enter' })
	await tick()
	await new Promise((r) => setTimeout(r, 50))
}
const gone = (menu: string) => vi.waitFor(() => expect(screen.queryByTestId(menu)).toBeNull())

describe('the block menu on a callout', () => {
	async function open(view: EditorView) {
		const { component } = render(BlockMenu, { props: { view: () => view } })
		;(component as unknown as { open(o: object): void }).open({ blocks: [0], boxed: false, anchor: { x: 5, y: 5 }, keyboard: true })
		await settled('block-menu')
		// Opened by key: focus is on the first row.
		expect(document.activeElement).toBe(screen.getByTestId('block-cut'))
	}

	it('Show icon and Show kind keep it open, each showing what the callout has now', async () => {
		const view = editorWith(doc(callout('note', p('Mind the gap<>'))))
		await open(view)
		for (const what of ['icon', 'kind']) {
			const row = screen.getByTestId(`callout-show-${what}`)
			for (let i = 0; i < 2; i++) {
				const was = checked(row)
				await pick(row)
				expect(screen.getByTestId(`callout-show-${what}`)).toBe(row)
				expect(checked(row)).toBe(was === 'true' ? 'false' : 'true')
				expect(checked(row)).toBe(String(!!view.state.doc.firstChild!.attrs[what]))
				expect(document.activeElement).toBe(row)
			}
		}
	})

	it('a row that does one thing closes it', async () => {
		const view = editorWith(doc(callout('note', p('Mind the gap<>'))))
		await open(view)
		await pick(screen.getByTestId('block-duplicate'))
		await gone('block-menu')
		expect(view.state.doc.childCount).toBe(2)
	})
})

describe('the table menu', () => {
	async function open(axis: 'row' | 'column') {
		const view = editorWith(doc(table(tr(th('A'), th('B')), tr(td('1'), td('2')))))
		view.dispatch(axisSelection(view.state, 0, axis, 0)!)
		const anchor = document.body.appendChild(document.createElement('button'))
		render(TableMenu, { props: { view, asked: { axis, index: 0, count: 2, tablePos: 0, anchor } } })
		await settled('table-menu')
		return view
	}

	it('Header row keeps it open, showing whether the table has one now', async () => {
		const view = await open('row')
		const row = screen.getByTestId('table-header-row')
		expect(checked(row)).toBe('true')
		for (const has of [false, true]) {
			await pick(row)
			expect(screen.getByTestId('table-header-row')).toBe(row)
			expect(hasHeaderRow(view.state.doc.firstChild!)).toBe(has)
			expect(checked(row)).toBe(String(has))
			expect(document.activeElement).toBe(row)
		}
	})

	it('an alignment, one pick from three, closes it', async () => {
		const view = await open('column')
		await pick(screen.getByTestId('table-align-center'))
		await gone('table-menu')
		expect(view.state.doc.firstChild!.firstChild!.firstChild!.attrs.align).toBe('center')
	})
})
