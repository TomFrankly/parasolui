// ActionBar: registered actions as a named toolbar of icon buttons. Each button is named by the
// action's label (what it will do now), says its shortcut, runs the action, and is off while the
// action can't run. One Tab stop; ← → wrap between the enabled buttons, Home / End jump.
// The jest-dom matchers' types (the setup file loads them at run time).
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { ActionRegistry } from '../../actions'
import { ActionBar, type BarAction } from './index'

afterEach(cleanup)

function open(enabled = true) {
	const expand = vi.fn()
	const download = vi.fn()
	const remove = vi.fn()
	let starred = false
	const registry = new ActionRegistry().register(
		{ id: 'image.expand', label: 'Expand', icon: 'lucide:expand', keys: ['Space'], run: expand },
		{ id: 'image.download', label: 'Download', icon: 'lucide:download', keys: ['Mod+S'], enabled: () => enabled, run: download },
	)
	const star: BarAction = { id: 'image.star', label: 'Star', labelNow: () => (starred ? 'Unstar' : 'Star'), run: () => (starred = !starred) }
	const own: BarAction = { id: 'image.delete', label: 'Delete', run: remove }
	render(ActionBar, { label: 'Picture', registry, actions: ['image.expand', 'missing', 'image.download', star, own] })
	const bar = screen.getByRole('toolbar', { name: 'Picture' })
	const button = (name: string) => screen.getByRole('button', { name })
	return { bar, button, expand, download, remove }
}

describe('ActionBar', () => {
	it('is a named toolbar with a button per action found, in order', () => {
		const { bar } = open()
		expect(bar).toHaveAttribute('aria-orientation', 'horizontal')
		expect(bar).toHaveAttribute('data-export-skip')
		const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))
		expect(names).toEqual(['Expand', 'Download', 'Star', 'Delete'])
	})

	it("names a button by the action's label now and gives its shortcut", () => {
		const { button } = open()
		expect(button('Expand')).toHaveAttribute('aria-keyshortcuts', 'Space')
		expect(button('Download').getAttribute('aria-keyshortcuts')).toMatch(/^(Meta|Control)\+S$/)
		expect(button('Delete')).not.toHaveAttribute('aria-keyshortcuts')
	})

	it('a click runs the action', async () => {
		const { button, expand, remove } = open()
		await fireEvent.click(button('Expand'))
		await fireEvent.click(button('Delete'))
		expect(expand).toHaveBeenCalledOnce()
		expect(remove).toHaveBeenCalledOnce()
	})

	it("is off while the action can't run, and doesn't run it", async () => {
		const { button, download } = open(false)
		expect(button('Download')).toBeDisabled()
		await fireEvent.click(button('Download'))
		expect(download).not.toHaveBeenCalled()
	})

	it('has one Tab stop, on the first button', () => {
		open()
		const stops = screen.getAllByRole('button').filter((b) => b.tabIndex === 0)
		expect(stops.map((b) => b.getAttribute('aria-label'))).toEqual(['Expand'])
	})

	it('← → move between the enabled buttons and wrap, Home and End jump', async () => {
		const { bar, button } = open(false)
		button('Expand').focus()
		await fireEvent.keyDown(bar, { key: 'ArrowRight' })
		// Download is off, so it is skipped.
		expect(document.activeElement).toBe(button('Star'))
		expect(button('Star').tabIndex).toBe(0)
		expect(button('Expand').tabIndex).toBe(-1)
		await fireEvent.keyDown(bar, { key: 'End' })
		expect(document.activeElement).toBe(button('Delete'))
		await fireEvent.keyDown(bar, { key: 'ArrowRight' })
		expect(document.activeElement).toBe(button('Expand'))
		await fireEvent.keyDown(bar, { key: 'ArrowLeft' })
		expect(document.activeElement).toBe(button('Delete'))
		await fireEvent.keyDown(bar, { key: 'Home' })
		expect(document.activeElement).toBe(button('Expand'))
	})

	it('centers on the bottom edge with place="bottom"', () => {
		const expand = vi.fn()
		render(ActionBar, { label: 'Lightbox', place: 'bottom', actions: [{ id: 'x', label: 'Expand', run: expand }] })
		expect(screen.getByRole('toolbar', { name: 'Lightbox' })).toHaveClass('bottom')
	})
})

describe('menuAll', () => {
	it('shows the ⋯ even with no `more`, and its menu lists the buttons’ actions above the `more` ones', async () => {
		vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
		const run = vi.fn()
		render(ActionBar, { props: { label: 'Image', actions: [{ id: 'a', label: 'Expand', run }, { id: 'b', label: 'Download', run }], more: [{ id: 'c', label: 'Alt text', run }], menuAll: true, 'data-testid': 'bar' } })
		const buttons = [...screen.getByTestId('bar').querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))
		expect(buttons).toEqual(['Expand', 'Download', 'Image actions'])
		const more = screen.getByTestId('bar-more')
		more.focus()
		await fireEvent.keyDown(more, { key: 'Enter' })
		const menu = await screen.findByTestId('bar-menu')
		expect([...menu.querySelectorAll('[role="menuitem"]')].map((r) => r.textContent?.trim())).toEqual(['Expand', 'Download', 'Alt text'])
		expect(menu.querySelectorAll('[role="separator"]').length).toBe(1)
		vi.restoreAllMocks()
	})

	it('without it, a bar with nothing for a menu has no ⋯', () => {
		render(ActionBar, { props: { label: 'Image', actions: [{ id: 'a', label: 'Expand', run: () => {} }], 'data-testid': 'bar' } })
		expect(screen.queryByTestId('bar-more')).toBeNull()
	})

	it('folds as soon as `fullFrom` says it takes more room than there is', async () => {
		let measured = () => {}
		vi.stubGlobal('ResizeObserver', class { constructor(seen: () => void) { measured = seen } observe() {} disconnect() {} })
		const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
		const actions: BarAction[] = [1, 2, 3].map((i) => ({ id: `a${i}`, label: `Action ${i}`, run: () => {} }))
		const { rerender } = render(ActionBar, { label: 'Picture', actions, fullFrom: 100 })
		measured()
		await tick()
		const folded = () => screen.getByRole('toolbar').hasAttribute('data-folded')
		expect(folded()).toBe(false)
		await rerender({ fullFrom: 400 })
		expect(folded()).toBe(true)
		wide.mockRestore()
		vi.unstubAllGlobals()
	})

	it('folds into one menu while its parent is narrower than it needs, whatever changes', async () => {
		let measured = () => {}
		vi.stubGlobal('ResizeObserver', class { constructor(seen: () => void) { measured = seen } observe() {} disconnect() {} })
		let width = 0
		const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width)
		let s = 3
		const rnd = (n: number) => ((s = (s * 1664525 + 1013904223) >>> 0), Math.floor((s / 2 ** 32) * n))
		const all: BarAction[] = Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, label: `Action ${i}`, run: () => {} }))
		let actions = all.slice(0, 3)
		let fullFrom: number | undefined
		const { rerender } = render(ActionBar, { label: 'Picture', actions, fullFrom })
		for (let i = 0; i < 300; i++) {
			const what = rnd(10)
			if (what < 7) {
				width = rnd(8) ? rnd(400) : 0
				measured()
				await tick()
			} else if (what < 9) await rerender({ actions: (actions = all.slice(0, 1 + rnd(6))) })
			else await rerender({ fullFrom: (fullFrom = [undefined, 0, 100, 250][rnd(4)]) })
			// A button is 24px with 1px between, in 6px of padding and border; it shows them all from twice that.
			const under = fullFrom ?? 2 * (actions.length * 25 - 1 + 6)
			expect(screen.getByRole('toolbar').hasAttribute('data-folded')).toBe(actions.length > 1 && width > 0 && width < under)
		}
		wide.mockRestore()
		vi.unstubAllGlobals()
	})
})
