// Where focus goes when a DropdownMenu closes: back to its button, unless the picked row put it
// somewhere on purpose (Rename's field), which keeps it.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import Fixture from './CloseFocusFixture.test.svelte'

afterEach(cleanup)

const button = () => screen.getByText('Options')
async function openMenu(props = {}) {
	render(Fixture, { props })
	button().focus()
	await fireEvent.keyDown(button(), { key: 'Enter' })
	const menu = await screen.findByRole('menu')
	await vi.waitFor(() => expect(menu.contains(document.activeElement)).toBe(true))
	return menu
}
async function closed() {
	await vi.waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
	// The close's own focus comes a tick or a frame after.
	await new Promise((r) => setTimeout(r, 50))
}

describe('focus when a DropdownMenu closes', () => {
	it.each([{ after: false }, { after: true }])('stays in the field a row opened (after the menu in the page: $after)', async (props) => {
		await openMenu(props)
		await fireEvent.keyDown(screen.getByText('Rename'), { key: 'Enter' })
		await closed()
		expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }))
	})
	it('goes back to the button after a row that moves none', async () => {
		await openMenu()
		await fireEvent.keyDown(screen.getByText('Duplicate'), { key: 'Enter' })
		await closed()
		expect(document.activeElement).toBe(button())
	})
	it('goes back to the button after Escape', async () => {
		const menu = await openMenu()
		await fireEvent.keyDown(menu, { key: 'Escape' })
		await closed()
		expect(document.activeElement).toBe(button())
	})
})
