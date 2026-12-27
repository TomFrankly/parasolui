// A monitor's line: a value that stays needs only the ends of its stretch.
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import Monitor from './monitor.svelte'

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

it('draws the same line as every sample would, with a point only where the value turns', async () => {
	const frames: FrameRequestCallback[] = []
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
	vi.stubGlobal('IntersectionObserver', undefined)
	const { rerender } = render(Monitor, { value: 0, label: 'Speed', seconds: 1 })
	flushSync()
	let seed = 5
	const rnd = (n: number) => ((seed = (seed * 48271) % 2147483647), seed % n)
	const samples: { at: number; v: number }[] = []
	let v = 0
	for (let i = 0; i < 400; i++) {
		if (rnd(6) === 0) v = [0, 3, -2.5, 7, 7, 100][rnd(6)]
		await rerender({ value: v })
		const now = i * 16
		frames.splice(0).forEach((cb) => cb(now))
		flushSync()
		samples.push({ at: now, v })
		const seen = samples.filter((s) => s.at >= now - 1000)
		if (seen.length < 2) continue
		const lo = Math.min(...seen.map((s) => s.v))
		const hi = Math.max(...seen.map((s) => s.v))
		const y = (s: { v: number }) => (hi === lo ? 12 : 24 - ((s.v - lo) / (hi - lo)) * 24).toFixed(1)
		const x = (s: { at: number }) => (((s.at - (now - 1000)) / 1000) * 100).toFixed(1)
		const drawn = document.querySelector('polyline')!.getAttribute('points')!.split(' ')
		const every = seen.map((s) => `${x(s)},${y(s)}`)
		// Each point drawn is one of the samples, in order, and each left out sits on the level line between two that are drawn.
		let at = 0
		for (const point of every) {
			if (point === drawn[at]) at++
			else expect([drawn[at - 1].split(',')[1], drawn[at].split(',')[1]]).toEqual([point.split(',')[1], point.split(',')[1]])
		}
		expect(at).toBe(drawn.length)
	}
	v = 1
	for (let i = 400; i < 600; i++) {
		await rerender({ value: v })
		frames.splice(0).forEach((cb) => cb(i * 16))
		flushSync()
	}
	expect(document.querySelector('polyline')!.getAttribute('points')!.split(' ')).toHaveLength(2)
})
