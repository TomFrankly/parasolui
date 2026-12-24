import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { siteRouter } from './router'

const tick = () => new Promise((done) => setTimeout(done, 0))
/** The next popstate, after the browser's Back has gone through. */
const popped = () => new Promise((done) => addEventListener('popstate', done, { once: true }))

let stop: () => void
let link: HTMLAnchorElement
beforeEach(() => {
	history.replaceState(null, '', '/docs/a')
	link = Object.assign(document.createElement('a'), { href: '/docs/b' })
	document.body.append(link)
})
afterEach(() => {
	stop?.()
	link.remove()
})

describe('siteRouter', () => {
	it('carries a setting the site keeps in the address onto the page a link goes to', async () => {
		const show = vi.fn(async () => true)
		stop = siteRouter({ resolve: (url) => url.pathname, show, scroller: () => document.body, carry: (url) => (url.searchParams.set('for', 'agent'), url) })
		link.click()
		await tick()
		expect(show).toHaveBeenCalledWith('/docs/b', expect.objectContaining({ search: '?for=agent' }))
		expect(location.pathname + location.search).toBe('/docs/b?for=agent')
	})

	it('takes a page that rewrote its own query as the same page when a history entry on it closes', async () => {
		const show = vi.fn(async () => true)
		stop = siteRouter({ resolve: (url) => url.pathname, show, scroller: () => document.body })
		// A menu's entry on top of the page, then the page writes ?for into it, as a pick there does.
		history.pushState(null, '', location.href)
		history.replaceState(null, '', '/docs/a?for=agent')
		const back = popped()
		history.back()
		await back
		await tick()
		expect(show).not.toHaveBeenCalled()
	})
})

describe('fetching a page before the click', () => {
	const seen: string[] = []
	const start = () => {
		seen.length = 0
		stop = siteRouter({ resolve: (url) => (url.pathname.startsWith('/docs/') ? url.pathname : null), show: async () => true, prefetch: (id) => seen.push(id), scroller: () => document.body })
	}
	const at = (type: string, x: number, on: Element = link) => on.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: x, screenX: x, screenY: x }), { pointerType: 'mouse' }))
	const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

	it('waits for the pointer to rest on a link, and does nothing for one that passes over', async () => {
		start()
		at('pointerover', 1)
		at('pointermove', 2)
		at('pointerleave', 3)
		await wait(100)
		expect(seen).toEqual([])
		at('pointerover', 4)
		at('pointermove', 5)
		await wait(100)
		expect(seen).toEqual(['/docs/b'])
	})

	it('fetches at once on a press', () => {
		start()
		at('pointerover', 1)
		at('pointerdown', 1)
		expect(seen).toEqual(['/docs/b'])
	})

	it('leaves alone what a click would leave to the browser', () => {
		start()
		const other = ['/elsewhere', 'https://example.com/docs/b', '/docs/a', '/docs/c'].map((href, i) => Object.assign(document.createElement('a'), { href, target: i === 3 ? '_blank' : '' }))
		for (const a of other) (document.body.append(a), at('pointerover', 1, a), at('pointerdown', 1, a), a.remove())
		expect(seen).toEqual([])
	})

	it('stops with the router', () => {
		start()
		at('pointerover', 1)
		stop()
		at('pointerdown', 1)
		expect(seen).toEqual([])
	})
})
