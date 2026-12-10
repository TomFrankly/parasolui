// RowWindow's offsets with a list that changes under measured heights (a .svelte test, so the list is state).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_SCROLL, RowWindow } from './row-window.svelte'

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

describe('RowWindow with fixed heights', () => {
	let observed = 0
	let fire: (entries: { el: Element; h: number }[]) => void = () => {}
	afterEach(() => vi.unstubAllGlobals())
	const setup = () => {
		observed = 0
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(cb: (e: unknown[]) => void) {
					fire = (entries) => cb(entries.map(({ el, h }) => ({ target: el, borderBoxSize: [{ blockSize: h }] })))
				}
				observe() {
					observed++
				}
				unobserve() {}
				disconnect() {}
			},
		)
		vi.stubGlobal('requestAnimationFrame', (f: () => void) => (f(), 0))
	}
	const ROW = 35
	const HEAD = 40
	/** Rows, with a heading before every 50th. */
	const estimate = (it: { key: string }) => (it.key.startsWith('h') ? HEAD : ROW)
	const headed = (n: number) => Array.from({ length: n }, (_, i) => ({ key: i % 50 ? `k${i}` : `h${i}` }))
	const CASES = [
		{ name: 'an itemized list with rows and headings', n: 20_000, make: (n: number, fixed: () => boolean) => new RowWindow(() => headed(n), estimate, { fixed }) },
		{ name: 'a positional list', n: 200_000, make: (n: number, fixed: () => boolean) => new RowWindow<{ key: string }>(() => [], estimate, { fixed, positional: () => ({ count: n, at: (i) => ({ key: `k${i}` }), indexOf: (k) => Number(k.slice(1)), estimate: ROW }) }) },
		{ name: 'a positional list taller than MAX_SCROLL', n: 600_000, make: (n: number, fixed: () => boolean) => new RowWindow<{ key: string }>(() => [], estimate, { fixed, positional: () => ({ count: n, at: (i) => ({ key: `k${i}` }), indexOf: (k) => Number(k.slice(1)), estimate: ROW }) }) },
	]

	for (const { name, n, make } of CASES) {
		it(`over ${name}, puts each item at the sum of the estimates before it on the first frame of a jump, and never measures`, () => {
			setup()
			const win = make(n, () => true)
			expect(win.fixed).toBe(true)
			const keys = Array.from({ length: n }, (_, i) => win.at(i).key)
			const off = [0]
			for (const k of keys) off.push(off[off.length - 1] + estimate({ key: k }))
			const total = off[n]
			const drawn = Math.min(total, MAX_SCROLL)
			win.viewH = 700
			for (const s of [0, 12_345, 400_000.5, drawn / 2, drawn - 700]) {
				win.scrollTop = s
				const r = win.range
				const v = (s * (total - 700)) / Math.max(1, drawn - 700)
				// The drawn items reach past the screen at the place the scroll position stands for.
				expect(off[r.start], `${s}`).toBeLessThanOrEqual(Math.max(0, v - win.overscan))
				expect(off[r.end]).toBeGreaterThanOrEqual(Math.min(total, v + 700))
				// Each drawn item is where the gap above and the estimates before it put it: unscaled,
				// exactly its offset; scaled, the item at the scroll position sits right under it.
				if (drawn === total) expect(r.top).toBe(off[r.start])
				else expect(r.top + (off[win.indexAt(s)] - off[r.start])).toBeCloseTo(s - (v - off[win.indexAt(s)]), 6)
				expect(r.top + (off[r.end] - off[r.start]) + r.bottom).toBeCloseTo(drawn, 6)
				expect(win.heightOf(keys[r.start])).toBe(off[r.start + 1] - off[r.start])
				// Drawing the items measures none of them, and no height ever reported moves a gap.
				for (const it of win.visible) win.measure(it.key)({} as HTMLElement)
				fire(win.visible.map((it) => ({ el: {} as HTMLElement, h: 90 + Number(it.key.slice(1)) })))
				expect(observed).toBe(0)
				expect(win.range).toEqual(r)
			}
		})
	}

	it('measures again once its heights stop being fixed, and stops when they are fixed again', () => {
		setup()
		let fixed = $state(true)
		const win = new RowWindow(() => headed(1000), estimate, { fixed: () => fixed })
		const el = {} as HTMLElement
		win.measure('k1')(el)
		expect(observed).toBe(0)
		fixed = false
		win.measure('k1')(el)
		expect(observed).toBe(1)
		fire([{ el, h: 90 }])
		expect(win.offsets[2]).toBe(HEAD + 90)
		expect(win.heightOf('k1')).toBe(90)
		fixed = true
		expect(win.offsets[2]).toBe(HEAD + ROW)
		expect(win.heightOf('k1')).toBe(ROW)
	})

	it("turns the browser's scroll anchoring off on its scroller while its heights are fixed", () => {
		setup()
		for (const fixed of [true, false]) {
			const win = new RowWindow(() => headed(1000), estimate, { fixed: () => fixed })
			const el = { style: {}, scrollHeight: 0, clientHeight: 0, scrollTop: 0, addEventListener() {}, removeEventListener() {} } as unknown as HTMLElement
			win.scroller(el)
			expect(el.style.overflowAnchor).toBe(fixed ? 'none' : '')
		}
	})
})
