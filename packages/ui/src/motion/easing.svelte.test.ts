// paneEasing: on while a tracked element's width transition runs, off once it ends or is cancelled,
// so parts that fit themselves to their width (the table's columns, the gallery's count) lay out once.
import { describe, expect, it, vi } from 'vitest'
import { paneEasing } from './easing.svelte'

const fire = (el: Element, type: string, propertyName = 'width') => {
	const e = new Event(type) as TransitionEvent
	Object.defineProperty(e, 'propertyName', { value: propertyName })
	el.dispatchEvent(e)
}

describe('paneEasing', () => {
	it('is on from a width transition starting until it ends', () => {
		const el = document.createElement('div')
		const stop = paneEasing.track(el)
		expect(paneEasing.on).toBe(false)
		fire(el, 'transitionrun')
		fire(el, 'transitionrun')
		expect(paneEasing.on).toBe(true)
		fire(el, 'transitionend')
		expect(paneEasing.on).toBe(false)
		stop()
	})
	it('ignores other properties, ends on cancel, and lets go when the element leaves', () => {
		const el = document.createElement('div')
		const stop = paneEasing.track(el)
		fire(el, 'transitionrun', 'opacity')
		expect(paneEasing.on).toBe(false)
		fire(el, 'transitionrun')
		fire(el, 'transitioncancel')
		expect(paneEasing.on).toBe(false)
		fire(el, 'transitionrun')
		stop()
		expect(paneEasing.on).toBe(false)
	})
	// A table scrolling to the row a side page closed on waits for the pane's ease (a benchmark page: the
	// close's first frame waited on drawing that row's neighbors).
	it('runs `after` at once when nothing eases, else once the expected ease has ended', async () => {
		let frames = new Map<number, FrameRequestCallback>()
		let n = 0
		vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => (frames.set(++n, f), n))
		vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
		const frame = () => {
			const due = frames
			frames = new Map()
			due.forEach((f) => f(0))
		}
		const now = vi.fn()
		paneEasing.after(now)
		expect(now).toHaveBeenCalledOnce()

		const el = document.createElement('div')
		const stop = paneEasing.track(el)
		const later = vi.fn()
		paneEasing.expect()
		paneEasing.after(later)
		expect(later).not.toHaveBeenCalled()
		fire(el, 'transitionrun')
		frame()
		frame()
		frame()
		expect(later).not.toHaveBeenCalled()
		fire(el, 'transitionend')
		frame()
		expect(later).toHaveBeenCalledOnce()

		const cancelled = vi.fn()
		paneEasing.expect()
		paneEasing.after(cancelled)()
		frame()
		frame()
		frame()
		expect(cancelled).not.toHaveBeenCalled()
		stop()
		vi.unstubAllGlobals()
	})
})
