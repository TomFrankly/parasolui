// keepScrollGutter (scroll-gutter.ts): swaps Bits UI's body padding for a kept gutter while it locks.
// The layout itself (nothing moves) is checked in Chromium by apps/catalog/tests/scroll-lock.spec.ts.
import { describe, expect, it } from 'vitest'
import { keepScrollGutter } from './scroll-gutter'

/** What Bits UI's body scroll lock writes when the viewport has a 15px scrollbar. */
function bitsLock(padding = 15) {
	document.body.style.setProperty('padding-right', `${padding}px`)
	document.body.style.setProperty('margin-right', '0px')
	document.body.style.setProperty('--scrollbar-width', '15px')
	document.body.style.setProperty('overflow', 'hidden')
}

/** What it writes back from its snapshot when the lock comes off. */
function bitsUnlock(before: Record<string, string> = {}) {
	for (const prop of ['padding-right', 'margin-right', '--scrollbar-width', 'overflow']) {
		if (before[prop]) document.body.style.setProperty(prop, before[prop])
		else document.body.style.removeProperty(prop)
	}
}

const settle = () => new Promise((resolve) => setTimeout(resolve))
const root = document.documentElement

describe('keepScrollGutter', () => {
	keepScrollGutter()

	it('keeps the gutter on <html> instead of padding <body> while Bits locks', async () => {
		bitsLock()
		await settle()
		expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('stable')
		expect(document.body.style.getPropertyValue('padding-right')).toBe('')
		expect(document.body.style.getPropertyValue('margin-right')).toBe('')
		// The lock itself stays.
		expect(document.body.style.getPropertyValue('overflow')).toBe('hidden')

		bitsUnlock()
		await settle()
		expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('')
		expect(document.body.getAttribute('style') ?? '').toBe('')
	})

	it("keeps the page's own body padding, and its own gutter after", async () => {
		root.style.setProperty('scrollbar-gutter', 'auto')
		document.body.style.setProperty('padding-right', '2rem')
		await settle()
		bitsLock(47)
		await settle()
		expect(document.body.style.getPropertyValue('padding-right')).toBe('2rem')
		expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('stable')

		bitsUnlock({ 'padding-right': '2rem' })
		await settle()
		expect(document.body.style.getPropertyValue('padding-right')).toBe('2rem')
		expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('auto')
		root.style.removeProperty('scrollbar-gutter')
		document.body.removeAttribute('style')
		await settle()
	})

	it('leaves a lock alone when Bits added no padding (overlay scrollbars, short pages)', async () => {
		document.body.style.setProperty('overflow', 'hidden')
		document.body.style.setProperty('pointer-events', 'none')
		await settle()
		expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('')
		document.body.removeAttribute('style')
		await settle()
	})
})
