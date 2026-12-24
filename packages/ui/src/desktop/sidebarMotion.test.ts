/** A Sidebar opening and closing: closing clips away a copy of the open one over the rail; opening uncovers the sidebar itself, with no copy made. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './SidebarButtonsFixture.test.svelte'

class StubObserver {
	observe() {}
	unobserve() {}
	disconnect() {}
}
/** Each animation begun, and the element it's on. */
let moved: { el: Element; frames: Keyframe[]; end: () => void }[] = []
beforeEach(() => {
	moved = []
	vi.stubGlobal('ResizeObserver', StubObserver)
	vi.stubGlobal('IntersectionObserver', StubObserver)
	Element.prototype.animate = function (this: Element, frames: Keyframe[]) {
		let end = () => {}
		const finished = new Promise<void>((done) => (end = done))
		moved.push({ el: this, frames, end })
		return { finished, cancel: end } as unknown as Animation
	} as typeof Element.prototype.animate
	// Laid out as sidebar.css has it.
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const width = this.classList.contains('parasol-sidebar') ? (this.getAttribute('data-mode') === 'open' ? 208 : 48) : 0
		return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: 600, width, height: 600, toJSON() {} }
	})
})
afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
	delete (Element.prototype as Partial<Element>).animate
	cleanup()
})

it('makes a copy to close with, and none to open with', async () => {
	const { rerender } = render(Fixture, { mode: 'open', buttons: [] })
	const nav = screen.getByRole('navigation')
	for (const speed of ['fast', 'base']) nav.style.setProperty(`--parasol-duration-${speed}`, '200ms')
	const copied = vi.spyOn(nav, 'cloneNode')
	const change = async (mode: 'open' | 'rail') => {
		moved = []
		await rerender({ mode })
		await tick()
		return moved.map((m) => [m.el === nav ? 'sidebar' : m.el.hasAttribute('data-sidebar-ghost') ? 'copy' : 'other', Object.keys(m.frames[0]).join()])
	}
	expect(await change('rail')).toEqual([['sidebar', 'marginInlineEnd'], ['copy', 'clipPath']])
	expect(copied).toHaveBeenCalledTimes(1)
	const copy = document.querySelector('[data-sidebar-ghost]')!
	expect(copy.getAttribute('aria-hidden')).toBe('true')
	expect(copy.textContent).toContain('Workspace')
	// Pressed again part way: the copy goes at once.
	expect(await change('open')).toEqual([['sidebar', 'marginInlineEnd'], ['sidebar', 'clipPath']])
	expect(document.querySelector('[data-sidebar-ghost]')).toBeNull()
	expect(copied).toHaveBeenCalledTimes(1)
})
