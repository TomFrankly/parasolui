// RowWindow's offsets with a list that changes under measured heights (a .svelte test, so the list is state).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RowWindow } from './row-window.svelte'

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}` }))

describe('RowWindow offsets', () => {
	let fire: (entries: { el: Element; h: number }[]) => void = () => {}
	afterEach(() => vi.unstubAllGlobals())
	const setup = () => {
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(cb: (e: unknown[]) => void) {
					fire = (entries) => cb(entries.map(({ el, h }) => ({ target: el, borderBoxSize: [{ blockSize: h }] })))
				}
				observe() {}
				unobserve() {}
				disconnect() {}
			},
		)
		vi.stubGlobal('requestAnimationFrame', (f: () => void) => (f(), 0))
	}
	const el = () => ({}) as HTMLElement

	it('places each item at the sum of the heights before it, measured or not, whichever way it looks them up', () => {
		setup()
		let seed = 5
		const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
		// Two estimates (rows and headers), heights measured for some, the list changing under them.
		let list = $state.raw(items(400))
		const win = new RowWindow(() => list, (it) => (Number(it.key.slice(1)) % 9 ? 20 : 44))
		const els = new Map<string, HTMLElement>()
		const measured = new Map<string, number>()
		// Each measured item is as tall as measured; every unmeasured one with an estimate is as tall as the others with it.
		const expectSums = () => {
			const off = win.offsets
			const byEst = new Map<number, number>()
			for (let i = 0; i < list.length; i++) {
				const h = off[i + 1] - off[i]
				const m = measured.get(list[i].key)
				if (m !== undefined) {
					expect(h, list[i].key).toBeCloseTo(m, 6)
					continue
				}
				const e = Number(list[i].key.slice(1)) % 9 ? 20 : 44
				if (!byEst.has(e)) byEst.set(e, h)
				expect(h, list[i].key).toBeCloseTo(byEst.get(e)!, 6)
			}
		}
		for (let round = 0; round < 6; round++) {
			const batch = Array.from({ length: round < 3 ? 15 : 300 }, () => list[rnd(list.length)].key)
			for (const k of batch) {
				if (!els.has(k)) els.set(k, el())
				win.measure(k)(els.get(k)!)
			}
			const hs = batch.map((k) => ({ k, h: 18 + rnd(30) }))
			fire(hs.map(({ k, h }) => ({ el: els.get(k)!, h })))
			for (const { k, h } of hs) measured.set(k, h)
			expectSums()
			// Some items go and others come (a filter), so measured keys aren't all listed.
			if (round === 2) list = list.filter((_, i) => i % 3).concat(items(450).slice(400))
		}
	})
})
