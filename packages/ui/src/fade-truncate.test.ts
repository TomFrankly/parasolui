/** Fade truncation (flourish 61): a fade only while the text is cut off, and a tooltip only then. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fadeTruncate, isTruncated } from './fade-truncate'
import { shellTooltip, shellTooltipState } from './desktop/shellTooltip.svelte'

/** What the size observers watch, and `layout()`: their first call, after layout and before the paint. */
let watched = new Map<Element, (entries: { target: Element }[]) => void>()
const layout = () => {
	const calls = new Map<(entries: { target: Element }[]) => void, { target: Element }[]>()
	for (const [target, run] of watched) calls.set(run, [...(calls.get(run) ?? []), { target }])
	calls.forEach((entries, run) => run(entries))
}
beforeEach(() => {
	watched = new Map()
	vi.stubGlobal('ResizeObserver', class {
		constructor(private run: (entries: { target: Element }[]) => void) {}
		observe(el: Element) { watched.set(el, this.run) }
		unobserve(el: Element) { watched.delete(el) }
		disconnect() {}
	})
})

afterEach(() => {
	vi.unstubAllGlobals()
	document.body.innerHTML = ''
	shellTooltipState.current = null
})

/** An element whose box is `client` wide and whose text needs `scroll`. */
function sized(scroll: number, client = 100) {
	const el = document.createElement('span')
	el.textContent = 'Summary row under each column'
	Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => scroll })
	Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => client })
	document.body.append(el)
	return el
}

describe('fadeTruncate', () => {
	it('fades a line that is cut off, one line, no ellipsis', () => {
		const el = sized(180)
		const stop = fadeTruncate()(el)
		layout()
		expect(isTruncated(el)).toBe(true)
		expect(el.hasAttribute('data-truncated')).toBe(true)
		expect(el.style.whiteSpace).toBe('nowrap')
		expect(el.style.textOverflow).toBe('clip')
		expect(el.style.maskImage).toContain('linear-gradient(to right')
		;(stop as () => void)()
		expect(el.style.maskImage).toBe('')
		expect(watched.size).toBe(0)
	})

	it('fades at once where nothing observes sizes', () => {
		vi.stubGlobal('ResizeObserver', undefined)
		const el = sized(180)
		fadeTruncate(10)(el)
		expect(el.hasAttribute('data-truncated')).toBe(true)
		expect(el.style.maskImage).toContain('100% - 10px')
	})

	it('follows its text and its box', async () => {
		const el = sized(180)
		fadeTruncate()(el)
		layout()
		Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => 90 })
		el.textContent = 'Short'
		await Promise.resolve()
		expect(el.hasAttribute('data-truncated')).toBe(false)
		Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => 60 })
		layout()
		expect(el.hasAttribute('data-truncated')).toBe(true)
	})

	it('measures a whole list of titles before it draws any fade: one layout, not one each', () => {
		const order: string[] = []
		const els = Array.from({ length: 5 }, (_, i) => {
			const el = sized(i % 2 ? 180 : 80)
			Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => (order.push('read'), i % 2 ? 180 : 80) })
			const toggle = el.toggleAttribute.bind(el)
			el.toggleAttribute = (...args) => (order.push('draw'), toggle(...args))
			fadeTruncate()(el)
			return el
		})
		expect(order).toEqual([])
		layout()
		expect(order.lastIndexOf('read')).toBeLessThan(order.indexOf('draw'))
		expect(els.map((el) => el.hasAttribute('data-truncated'))).toEqual([false, true, false, true, false])
	})

	it('leaves a line that fits crisp', () => {
		const el = sized(80)
		fadeTruncate()(el)
		layout()
		expect(el.hasAttribute('data-truncated')).toBe(false)
		expect(el.style.maskImage).toBe('')
	})
})

describe('shellTooltip truncated', () => {
	it('shows the full text only while the element is cut off', () => {
		const fits = sized(80)
		const cut = sized(180)
		shellTooltip({ text: 'Fits', truncated: true })(fits)
		shellTooltip({ text: 'Summary row under each column', truncated: true })(cut)
		fits.dispatchEvent(new MouseEvent('mousemove'))
		expect(shellTooltipState.current).toBeNull()
		cut.dispatchEvent(new MouseEvent('mousemove'))
		expect(shellTooltipState.current?.tip.text).toBe('Summary row under each column')
	})
})
