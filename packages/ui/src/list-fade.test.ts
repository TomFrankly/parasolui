import { describe, expect, it, vi } from 'vitest'
import { LIST_FADE_PX, clippedEnds, listFade, listMask, revealRow } from './list-fade'

describe('clippedEnds', () => {
	it('is clipped only on the sides with more rows', () => {
		const box = { scrollHeight: 500, clientHeight: 200 }
		expect(clippedEnds({ ...box, scrollTop: 0 })).toEqual({ top: false, bottom: true })
		expect(clippedEnds({ ...box, scrollTop: 150 })).toEqual({ top: true, bottom: true })
		expect(clippedEnds({ ...box, scrollTop: 300 })).toEqual({ top: true, bottom: false })
		expect(clippedEnds({ scrollTop: 0, scrollHeight: 200, clientHeight: 200 })).toEqual({
			top: false,
			bottom: false,
		})
	})
})

describe('listMask', () => {
	it('has no mask when nothing is clipped', () => {
		expect(listMask(false, false, 6)).toBeNull()
	})

	it('fades only the clipped ends', () => {
		expect(listMask(false, true)?.image).toBe(
			`linear-gradient(to bottom, #000, #000 calc(100% - ${LIST_FADE_PX}px), transparent)`,
		)
		expect(listMask(true, false)?.image).toBe(
			`linear-gradient(to bottom, transparent, #000 ${LIST_FADE_PX}px, #000)`,
		)
	})

	it('leaves the scrollbar gutter solid', () => {
		const mask = listMask(true, true, 6)!
		expect(mask.image).toContain(', linear-gradient(#000, #000)')
		expect(mask.size).toBe('calc(100% - 6px) 100%, 6px 100%')
		expect(mask.position).toBe('0 0, 100% 0')
	})
})

describe('revealRow', () => {
	function list() {
		const el = document.createElement('div')
		for (let i = 0; i < 3; i++) {
			const row = document.createElement('div')
			row.setAttribute('role', 'option')
			el.append(row)
		}
		Object.defineProperty(el, 'scrollHeight', { value: 500 })
		let top = 120
		Object.defineProperty(el, 'scrollTop', {
			get: () => top,
			set: (v: number) => (top = v),
		})
		document.body.append(el)
		return el
	}

	it('scrolls to the very top for the first row and the very bottom for the last', () => {
		const el = list()
		revealRow(el, el.children[0])
		expect(el.scrollTop).toBe(0)
		revealRow(el, el.children[2])
		expect(el.scrollTop).toBe(500)
		el.remove()
	})

	/** A 200px-wide strip of five 80px chips at layout scale `scale` (screen px per layout px). */
	function strip(scale = 1, scrollLeft = 0) {
		const el = document.createElement('div')
		const chips: HTMLElement[] = []
		for (let i = 0; i < 5; i++) {
			const chip = document.createElement('button')
			chip.setAttribute('data-chip', '')
			chip.getBoundingClientRect = () => {
				const left = (i * 80 - el.scrollLeft) * scale
				return new DOMRect(left, 0, 80 * scale, 26 * scale)
			}
			el.append(chip)
			chips.push(chip)
		}
		let left = scrollLeft
		Object.defineProperties(el, {
			scrollWidth: { value: 400 },
			clientWidth: { value: 200 },
			offsetWidth: { value: 200 },
			scrollLeft: { get: () => left, set: (v: number) => (left = v) },
		})
		el.getBoundingClientRect = () => new DOMRect(0, 0, 200 * scale, 38 * scale)
		document.body.append(el)
		return { el, chips }
	}

	for (const scale of [0.9, 1, 1.25]) {
		it(`sideways (axis x, scale ${scale}): keeps the next chip peeking past the selected one`, () => {
			const { el, chips } = strip(scale)
			// Chip 2 spans 160..240; its neighbour 3 ends at 320, so the strip shows up to 320.
			revealRow(el, chips[2], '[data-chip]', { axis: 'x', fade: 24 })
			expect(el.scrollLeft).toBe(120)
			// Back left: chip 1 (80..160) with chip 0 peeking before it, so the strip starts at 0.
			revealRow(el, chips[1], '[data-chip]', { axis: 'x', fade: 24 })
			expect(el.scrollLeft).toBe(0)
			// First and last go to the very ends.
			revealRow(el, chips[4], '[data-chip]', { axis: 'x' })
			expect(el.scrollLeft).toBe(400)
			revealRow(el, chips[0], '[data-chip]', { axis: 'x' })
			expect(el.scrollLeft).toBe(0)
			el.remove()
		})
	}

	it('sideways: leaves the strip alone while the chip and its peek already show', () => {
		const { el, chips } = strip(1, 120)
		// View 120..320: chip 2 (160..240) is clear of the fades and chip 3 shows past it.
		revealRow(el, chips[2], '[data-chip]', { axis: 'x', fade: 24 })
		expect(el.scrollLeft).toBe(120)
		el.remove()
	})

	it('a middle row in a list keeps the next row in view (axis y, unchanged)', () => {
		const el = document.createElement('div')
		const rows: HTMLElement[] = []
		for (let i = 0; i < 6; i++) {
			const row = document.createElement('div')
			row.setAttribute('role', 'option')
			row.getBoundingClientRect = () => new DOMRect(0, i * 40 - el.scrollTop, 300, 40)
			el.append(row)
			rows.push(row)
		}
		let top = 0
		Object.defineProperties(el, {
			scrollHeight: { value: 240 },
			clientHeight: { value: 120 },
			offsetHeight: { value: 120 },
			scrollTop: { get: () => top, set: (v: number) => (top = v) },
		})
		el.getBoundingClientRect = () => new DOMRect(0, 0, 300, 120)
		document.body.append(el)
		// Row 2 (80..120) moving down: row 3 (to 160) shows under it.
		revealRow(el, rows[2])
		expect(el.scrollTop).toBe(40)
		el.remove()
	})

	it('ignores a row outside the list', () => {
		const el = list()
		revealRow(el, document.createElement('div'))
		expect(el.scrollTop).toBe(120)
		el.remove()
	})
})

describe('listFade', () => {
	it('a scroll that leaves the same ends clipped reads the scroller and writes nothing', () => {
		const el = document.createElement('div')
		Object.defineProperty(el, 'scrollHeight', { value: 1000 })
		Object.defineProperty(el, 'clientHeight', { value: 100 })
		document.body.append(el)
		const stop = listFade()(el) as () => void
		expect(el.hasAttribute('data-fade-bottom')).toBe(true)
		expect(el.hasAttribute('data-fade-top')).toBe(false)
		const styles = vi.spyOn(window, 'getComputedStyle')
		const seen = new MutationObserver(() => {})
		seen.observe(el, { attributes: true })
		// Into the middle: the top fade comes, so the mask is set (and the gutter measured) once.
		el.scrollTop = 300
		el.dispatchEvent(new Event('scroll'))
		expect(el.hasAttribute('data-fade-top')).toBe(true)
		expect(styles).toHaveBeenCalledTimes(1)
		// Further on, both ends still clipped: nothing measured but the scroll, nothing written.
		seen.takeRecords()
		for (const top of [400, 500, 600]) {
			el.scrollTop = top
			el.dispatchEvent(new Event('scroll'))
		}
		expect(styles).toHaveBeenCalledTimes(1)
		expect(seen.takeRecords()).toEqual([])
		styles.mockRestore()
		seen.disconnect()
		stop()
		el.remove()
	})
})
