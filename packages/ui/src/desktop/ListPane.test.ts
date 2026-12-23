// ListPane's `onopen` says how the row was opened, and its `edgeFade` reaches the list's listFade.
import { describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import ListPane from './ListPane.svelte'
import Fixture from './ListPaneTriageFixture.test.svelte'
import { RESULTS_DELAY_MS } from '../announce'
import { LIST_FADE_PX, listEdge } from '../list-fade'

describe('ListPane onopen', () => {
	it("passes 'key' for ↵ and 'click' for a click", async () => {
		const onopen = vi.fn()
		render(Fixture, { onopen })
		await fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Enter' })
		expect(onopen).toHaveBeenLastCalledWith('b', 'key')
		await fireEvent.click(screen.getByText('c'))
		expect(onopen).toHaveBeenLastCalledWith('c', 'click')
		expect(onopen).toHaveBeenCalledTimes(2)
	})
})

describe('ListPane edgeFade', () => {
	it('fades by default, and takes { fade, gap } as the list inset and the picked row clearance', () => {
		const on = render(Fixture)
		expect(listEdge(screen.getByRole('listbox'))).toBe(LIST_FADE_PX)
		on.unmount()
		render(Fixture, { edgeFade: { fade: false, gap: 10 } })
		const list = screen.getByRole('listbox')
		expect(list.style.marginBlock).toBe('10px')
		expect(listEdge(list)).toBe(10)
	})
})

describe('ListPane search', () => {
	it('says how many rows a search left, and when it left none', async () => {
		const view = render(Fixture, { query: '' })
		const said = () => document.querySelector('[data-parasol-announcer="polite"]')?.textContent
		await view.rerender({ query: 'b' })
		await vi.waitFor(() => expect(said()).toBe('1 result'), { timeout: RESULTS_DELAY_MS * 4 })
		await view.rerender({ query: 'zz' })
		await vi.waitFor(() => expect(said()).toBe('No results'), { timeout: RESULTS_DELAY_MS * 4 })
	})
})

describe('ListPane with many rows', () => {
	it('reads only the drawn rows’ keys for a change to one of them, however long the list', async () => {
		type Item = { id: string }
		const row = createRawSnippet((item: () => Item) => ({ render: () => `<b>${item().id}</b>` }))
		const reads: number[] = []
		for (const n of [200, 20_000]) {
			cleanup()
			let read = 0
			const items: Item[] = Array.from({ length: n }, (_, i) => ({ id: `r${i}` }))
			const view = render(ListPane<Item>, { items, key: (r: Item) => (read++, r.id), row, label: 'Rows', listId: 'rows' })
			const list = screen.getByRole('listbox')
			await fireEvent.keyDown(list, { key: 'ArrowDown' })
			await fireEvent.keyDown(list, { key: 'ArrowDown' })
			read = 0
			await view.rerender({ items: items.with(5, { id: 'five' }) })
			await fireEvent.keyDown(list, { key: 'ArrowDown' })
			reads.push(read)
			const on = list.querySelector('[aria-selected=true]')!
			expect([on.id, on.getAttribute('aria-posinset'), on.getAttribute('aria-setsize')]).toEqual(['rows-option-2', '3', String(n)])
			expect(list.getAttribute('aria-activedescendant')).toBe('rows-option-2')
			expect(list.textContent).toContain('five')
		}
		expect(reads[1]).toBe(reads[0])
	})
})
