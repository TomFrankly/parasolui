// windowWhileFilling: a layout draws near the screen while rows come in parts, then lets the rest
// out a step a frame, each step sized by what the last one's frame took, so no frame of it is long
// on a slow machine and a fast one is done in a few frames.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { windowWhileFilling } from './hold-top.svelte'
import type { ViewModel } from '../view-model.svelte'

afterEach(() => vi.unstubAllGlobals())

/**
 * Lets a layout out on a machine where drawing each px past the screen costs `perPx` ms, with a
 * frame at least 16.7 ms apart: how long each frame took, and how far past the screen it drew
 * at the end (null: the window's own overscan again).
 */
function letOut(perPx: number, win: { count: number; threshold: number; overscan: number; all?: (margin: number) => boolean }) {
	let pending: FrameRequestCallback | null = null
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => ((pending = cb), 1))
	vi.stubGlobal('cancelAnimationFrame', (): void => void (pending = null))
	let filling = $state(true)
	const vm = { get filling() { return filling } } as ViewModel
	let margin = 200
	const frames: number[] = []
	let over: { windowed: () => boolean; overscan: () => number | null } | null = null
	const stop = $effect.root(() => {
		over = windowWhileFilling(() => vm, () => ({
			count: win.count,
			threshold: win.threshold,
			overscan: win.overscan,
			get range() {
				return win.all?.(margin) ? { start: 0, end: win.count, top: 0, bottom: 0 } : { start: 10, end: 40, top: 0, bottom: 0 }
			},
		}))
	})
	flushSync()
	expect(over!.overscan()).toBe(200)
	filling = false
	flushSync()
	let now = 1000
	for (let i = 0; pending && i < 200; i++) {
		const cb: FrameRequestCallback = pending
		pending = null
		cb(now)
		flushSync()
		const drawn = over!.overscan() ?? win.overscan
		// This frame drew the px past the screen it added, on each side.
		const took = Math.max(16.7, 2 * (drawn - margin) * perPx)
		margin = drawn
		if (pending) frames.push(took)
		now += took
	}
	const end = { frames, overscan: over!.overscan(), windowed: over!.windowed() }
	stop()
	return end
}

describe('windowWhileFilling', () => {
	it('draws 200 px past the screen while rows come, then lets the rest out in frames of about 30 ms on a slow machine', () => {
		const { frames, overscan, windowed } = letOut(0.2, { count: 5000, threshold: 150, overscan: 600 })
		expect(overscan).toBeNull()
		expect(windowed).toBe(false)
		// The first step is sized before any frame says what a px costs; every one after to about 30 ms.
		expect(frames[0]).toBeCloseTo(40, 0)
		for (const f of frames.slice(1)) expect(f).toBeLessThanOrEqual(32)
		// 400 px on each side at 0.2 ms a px: 160 ms in all, so five frames or more.
		expect(frames.length).toBeGreaterThanOrEqual(5)
	})

	it('is done in a few frames on a fast machine', () => {
		const { frames, overscan } = letOut(0.01, { count: 5000, threshold: 150, overscan: 600 })
		expect(overscan).toBeNull()
		expect(frames.length).toBeLessThanOrEqual(3)
	})

	it('lets a short layout out until it draws every item, then stops being windowed', () => {
		const { frames, overscan, windowed } = letOut(0.2, { count: 50, threshold: 150, overscan: 600, all: (m) => m >= 1500 })
		expect(windowed).toBe(false)
		expect(overscan).toBeNull()
		for (const f of frames.slice(1)) expect(f).toBeLessThanOrEqual(32)
	})
})
