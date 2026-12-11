// In a card layout the Sidebar slides what's inside the main area, not the card; and what slides
// stops at the desktop shell, so an embedded shell measures nothing of the page around it.
import { afterEach, describe, expect, it } from 'vitest'
import { slidersOf } from './card-slide'
import { followers } from '../motion/reveal'
import { applyLook, LOOK_DEFAULT, lookRootOf } from '../look.svelte'

afterEach(() => {
	document.body.replaceChildren()
	delete document.documentElement.dataset.parasolLayout
})

function shell() {
	const page = document.body.appendChild(document.createElement('div'))
	const box = page.appendChild(document.createElement('div'))
	const after = page.appendChild(document.createElement('p'))
	const s = box.appendChild(document.createElement('div'))
	s.setAttribute('data-parasol-desktop-shell', '')
	const nav = s.appendChild(document.createElement('nav'))
	const main = s.appendChild(document.createElement('main'))
	main.className = 'parasol-desktop-main'
	const inner = main.appendChild(document.createElement('div'))
	const pinned = main.appendChild(document.createElement('div'))
	pinned.style.position = 'absolute'
	// jsdom lays nothing out: say each is in the layout.
	for (const el of [main, inner, pinned, after]) Object.defineProperty(el, 'offsetParent', { get: () => document.body })
	return { nav, main, inner, after }
}

describe('what the Sidebar slides', () => {
	it('stops at the desktop shell', () => {
		const { nav, main, after } = shell()
		expect(followers(nav)).toEqual([main])
		expect(followers(nav)).not.toContain(after)
	})
	for (const layout of ['float', 'inset', 'islands']) {
		it(`slides what's inside the card in ${layout}, not the card`, () => {
			const { nav, main, inner } = shell()
			document.documentElement.dataset.parasolLayout = layout
			expect(slidersOf(followers(nav))).toEqual([inner])
			expect(slidersOf(followers(nav))).not.toContain(main)
		})
	}
	it('slides the main area itself when it is flush', () => {
		const { nav, main } = shell()
		expect(slidersOf(followers(nav))).toEqual([main])
	})
	it('reads the layout from the nearest look root, not only <html>', () => {
		const { nav, main, inner } = shell()
		const box = main.closest('[data-parasol-desktop-shell]')!.parentElement!
		document.documentElement.dataset.parasolLayout = 'float'
		// A flush look on the shell's own frame wins over the page's card.
		applyLook(LOOK_DEFAULT, box)
		expect(lookRootOf(main)).toBe(box)
		expect(slidersOf(followers(nav))).toEqual([main])
		applyLook({ ...LOOK_DEFAULT, layout: 'islands' }, box)
		expect(slidersOf(followers(nav))).toEqual([inner])
	})
})

describe('look roots', () => {
	it('the nearest ancestor with a look wins', () => {
		const outer = document.body.appendChild(document.createElement('div'))
		const inner = outer.appendChild(document.createElement('div'))
		const el = inner.appendChild(document.createElement('span'))
		expect(lookRootOf(el)).toBe(document.documentElement)
		outer.dataset.parasolLayout = 'float'
		expect(lookRootOf(el)).toBe(outer)
		applyLook(LOOK_DEFAULT, inner)
		expect(inner.hasAttribute('data-parasol-look')).toBe(true)
		expect(inner.hasAttribute('data-parasol-layout')).toBe(false)
		expect(lookRootOf(el)).toBe(inner)
	})
	it('marks no look root on <html>', () => {
		applyLook({ ...LOOK_DEFAULT, layout: 'float' })
		expect(document.documentElement.hasAttribute('data-parasol-look')).toBe(false)
		expect(document.documentElement.dataset.parasolLayout).toBe('float')
		applyLook(LOOK_DEFAULT)
	})
})
