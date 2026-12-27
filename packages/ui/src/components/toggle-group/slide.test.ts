import { afterEach, describe, expect, it, vi } from 'vitest'
import { slideClip, slidePill } from './slide'

// The pill's clip mid-slide (QA 2026-11-19: its ends were square and clipped while it moved).
describe('slideClip', () => {
	const u = { w: 200, h: 28 }
	const fixed = [true, false, true, false]

	it('rounds a moving end with the pill radius and keeps room for the shadow', () => {
		const clip = slideClip([0, 100, 0, 20], fixed, u, 6, 16)
		expect(clip).toMatch(/^path\('M 26 -16 /)
		expect(clip).toContain('A 6 6 0 0 1 100 6')
		expect(clip).toContain('A 6 6 0 0 1 20 22')
		expect(clip).toContain('44')
	})

	it('has the same commands at the start and end, so it animates', () => {
		const cmds = (c: string) => c.replace(/-?[\d.]+/g, '#')
		expect(cmds(slideClip([0, 100, 0, 0], fixed, u, 6, 16))).toBe(cmds(slideClip([0, 0, 0, 100], fixed, u, 6, 16)))
	})

	it('runs a fixed end straight out past the pill for its shadow', () => {
		const clip = slideClip([0, 50, 0, 0], [true, false, true, true], u, 6, 16)
		expect(clip).toMatch(/^path\('M -16 -16 /)
	})
})

describe('slidePill', () => {
	afterEach(() => {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
		document.body.replaceChildren()
	})

	function group(chosen: number) {
		vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
		vi.stubGlobal('matchMedia', () => ({ matches: false }))
		const root = document.createElement('div')
		for (let i = 0; i < 3; i++) {
			const item = document.createElement('button')
			item.dataset.slot = 'toggle-group-item'
			item.dataset.state = i === chosen ? 'on' : 'off'
			item.style.cssText = `background-color: rgb(1, 2, ${i}); border-radius: 6px`
			Object.defineProperties(item, { offsetLeft: { value: 40 * i }, offsetTop: { value: 2 }, offsetWidth: { value: 40 }, offsetHeight: { value: 24 } })
			root.append(item)
		}
		document.body.append(root)
		return root
	}

	it('measures everything before it draws the pill, so many groups mounting do not lay out again for each', () => {
		const root = group(1)
		const late: string[] = []
		const real = window.getComputedStyle
		const drawn = () => root.querySelector<HTMLElement>('[data-sliding-layer]')?.style.width
		vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => (drawn() && late.push('style'), real.call(window, el, pseudo)))
		Object.defineProperty(root, 'offsetWidth', { get: () => (drawn() && late.push('layout'), 120) })

		const stop = slidePill(root)
		const pill = root.querySelector<HTMLElement>('[data-sliding-layer]')!
		expect(late).toEqual([])
		expect([pill.style.translate, pill.style.width, pill.style.height, pill.style.opacity]).toEqual(['40px 2px', '40px', '24px', '1'])
		expect(pill.style.background).toContain('rgb(1, 2, 1)')
		expect(root.hasAttribute('data-sliding-pill')).toBe(true)
		stop()
		expect(root.querySelector('[data-sliding-layer]')).toBeNull()
	})

	it('hides the pill where nothing is chosen', () => {
		const root = group(-1)
		const stop = slidePill(root)
		expect(root.querySelector<HTMLElement>('[data-sliding-layer]')!.style.opacity).toBe('0')
		stop()
	})
})
