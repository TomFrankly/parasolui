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
