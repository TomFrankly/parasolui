import { describe, expect, it } from 'vitest'
import { FADE, PEEK, revealItem } from './strip-scroll'

/** Where the row ends up: tabs of these widths in a row `width` wide, from `at`, showing tab `i`. */
function reveal(widths: number[], width: number, at: number, i: number) {
	const scrollWidth = widths.reduce((a, b) => a + b, 0)
	const list = { scrollWidth, clientWidth: width, scrollLeft: at, scrollTo: (o: { left: number }) => (list.scrollLeft = o.left) }
	const offsetLeft = widths.slice(0, i).reduce((a, b) => a + b, 0)
	const near = { matches: () => false }
	const item = { offsetLeft, offsetWidth: widths[i], previousElementSibling: i ? near : null, nextElementSibling: i < widths.length - 1 ? near : null }
	const go = () => (revealItem(list as unknown as HTMLElement, item as unknown as HTMLElement, false), list.scrollLeft)
	const to = go()
	// Asked again (the row's ResizeObserver does), it stays.
	expect(go()).toBe(to)
	return { to, start: offsetLeft - to, end: to + width - (offsetLeft + widths[i]) }
}

describe('revealItem', () => {
	it('keeps every tab whole, or the row full of it, at any width and from anywhere', () => {
		const widths = [170, 90, 170, 60, 170]
		for (let width = 60; width <= 400; width += 20)
			for (let at = 0; at <= 660 - width; at += 50)
				for (let i = 0; i < widths.length; i++) {
					const { start, end } = reveal(widths, width, at, i)
					const where = `tab ${i}, row ${width}, from ${at}`
					if (widths[i] <= width) expect(Math.min(start, end), where).toBeGreaterThanOrEqual(0)
					else expect(Math.max(start, end), where).toBeLessThanOrEqual(0)
				}
	})

	it('leaves the last tab at the row’s end when a tap there opens it', () => {
		expect(reveal([170, 170], 98, 242, 1).to).toBe(242)
	})

	it('has the next tab peek past the fade where there is room, and the end tabs go flush', () => {
		const widths = [100, 100, 100, 100, 100]
		expect(reveal(widths, 250, 0, 2).end).toBe(FADE + PEEK)
		expect(reveal(widths, 250, 250, 2).start).toBe(FADE + PEEK)
		expect(reveal(widths, 250, 250, 0).to).toBe(0)
		expect(reveal(widths, 250, 0, 4).to).toBe(250)
	})
})
