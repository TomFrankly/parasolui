// The dot on the curve runs only while the graph is on screen.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import CurveEditor from './curve-editor.svelte'

let frames: Map<number, FrameRequestCallback>
let see: (on: boolean) => void
beforeEach(() => {
	frames = new Map()
	let id = 0
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++id, cb), id))
	vi.stubGlobal('cancelAnimationFrame', (at: number) => {
		frames.delete(at)
	})
	vi.stubGlobal('IntersectionObserver', class {
		constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
			see = (on) => cb([{ isIntersecting: on }])
		}
		observe() {}
		disconnect() {}
	})
	vi.spyOn(performance, 'now').mockReturnValue(1000)
})
afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})
const frame = (now: number) => {
	const run = [...frames.values()]
	frames.clear()
	for (const cb of run) cb(now)
	flushSync()
	return run.length
}
const dot = () => document.querySelector<HTMLElement>('.parasol-curve-runner')?.style.left

it('stands still off screen, and goes on where it would have been', () => {
	const { unmount } = render(CurveEditor, { value: [0.25, 0.1, 0.25, 1], label: 'Ease' })
	flushSync()
	see(true)
	expect(frame(1300)).toBe(1)
	expect(dot()).toBe('25%')
	see(false)
	expect(frame(1600)).toBe(0)
	expect(dot()).toBe('25%')
	see(true)
	expect(frame(1900)).toBe(1)
	expect(dot()).toBe('75%')
	unmount()
	expect(frames.size).toBe(0)
})

it('runs where nothing says what is on screen', () => {
	vi.stubGlobal('IntersectionObserver', undefined)
	render(CurveEditor, { value: [0.25, 0.1, 0.25, 1], label: 'Ease' })
	flushSync()
	expect(frame(1600)).toBe(1)
	expect(dot()).toBe('50%')
})
