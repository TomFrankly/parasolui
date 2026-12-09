// Picking one option from a list finishes the task (issue #30): a radio row closes the whole menu,
// submenu and parent, and focus goes back to the button that opened it. Checkbox and switch rows,
// which people flip several at a time, keep it open. A radio row stays open only with a named
// `livePreview` reason. The same rows are the ContextMenu's.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './ChoiceRowsFixture.test.svelte'
import ContextFixture from '../context-menu/ContextChoiceFixture.test.svelte'

// jsdom lays nothing out, so every element has no boxes and Bits UI (through tabbable) takes the
// trigger for hidden and won't focus it. A box for every element, as a browser gives a shown one.
beforeEach(() => {
	vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
})
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
})

/** Lets Bits UI's close run: its state, then the presence and focus effects after a frame. */
async function settle() {
	for (let i = 0; i < 3; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}

describe('DropdownMenu.RadioItem', () => {
	it('closes the menu on a pick and returns focus to the trigger', async () => {
		const onclose = vi.fn()
		render(Fixture, { onclose })
		const row = await screen.findByTestId('sort-title')
		row.click()
		await settle()
		expect(row.getAttribute('aria-checked')).toBe('true')
		expect(onclose).toHaveBeenCalled()
		expect(screen.queryByTestId('menu')).toBeNull()
		expect(document.activeElement).toBe(screen.getByTestId('trigger'))
	})

	it('in a submenu, closes the submenu and its parent, and returns focus to the trigger', async () => {
		const onclose = vi.fn()
		render(Fixture, { onclose })
		const row = await screen.findByTestId('toc-right')
		row.click()
		await settle()
		expect(onclose).toHaveBeenCalled()
		expect(screen.queryByTestId('toc-menu')).toBeNull()
		expect(screen.queryByTestId('menu')).toBeNull()
		expect(document.activeElement).toBe(screen.getByTestId('trigger'))
	})

	it('stays open only with a named livePreview reason', async () => {
		const onclose = vi.fn()
		render(Fixture, { onclose })
		const row = await screen.findByTestId('width-narrow')
		row.click()
		await settle()
		expect(row.getAttribute('aria-checked')).toBe('true')
		expect(onclose).not.toHaveBeenCalled()
		expect(screen.queryByTestId('menu')).not.toBeNull()
		expect(row.hasAttribute('data-live-preview')).toBe(true)
	})
})

describe('DropdownMenu.CheckboxItem', () => {
	it('keeps the menu open (check row)', async () => {
		const onclose = vi.fn()
		render(Fixture, { onclose })
		const row = await screen.findByTestId('bold')
		row.click()
		await settle()
		expect(row.getAttribute('aria-checked')).toBe('true')
		expect(onclose).not.toHaveBeenCalled()
		expect(screen.queryByTestId('menu')).not.toBeNull()
	})

	it('keeps the menu open (switch row)', async () => {
		const onclose = vi.fn()
		render(Fixture, { onclose })
		const row = await screen.findByTestId('wrap')
		row.click()
		await settle()
		expect(row.getAttribute('aria-checked')).toBe('true')
		expect(onclose).not.toHaveBeenCalled()
		expect(screen.queryByTestId('menu')).not.toBeNull()
	})
})

describe('ContextMenu.RadioItem', () => {
	it('closes the whole menu from a submenu and returns focus to where it opened', async () => {
		const onclose = vi.fn()
		render(ContextFixture, { onclose })
		const row = await screen.findByTestId('align-center')
		row.click()
		await settle()
		expect(onclose).toHaveBeenCalled()
		expect(screen.queryByTestId('menu')).toBeNull()
		expect(document.activeElement).toBe(screen.getByTestId('area'))
	})

	it('keeps the menu open for a checkbox row', async () => {
		const onclose = vi.fn()
		render(ContextFixture, { onclose })
		const row = await screen.findByTestId('header')
		row.click()
		await settle()
		expect(row.getAttribute('aria-checked')).toBe('true')
		expect(onclose).not.toHaveBeenCalled()
	})
})
