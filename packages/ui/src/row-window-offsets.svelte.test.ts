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

	/** A scroller as far as the window reads it; `writes` lists every scroll position the window sets. */
	const scroller = (clientHeight: number) => {
		let top = 0
		let onScroll = () => {}
		const writes: number[] = []
		const sc = {
			clientHeight,
			clientTop: 0,
			scrollHeight: 0,
			style: {} as CSSStyleDeclaration,
			get scrollTop() {
				return top
			},
			set scrollTop(v: number) {
				writes.push(v)
				top = v
			},
			addEventListener: (_: string, f: () => void) => (onScroll = f),
			removeEventListener: () => {},
		}
		/** The user scrolls to `to`. */
		const scrollTo = (to: number) => {
			top = to
			onScroll()
		}
		return { el: sc as unknown as HTMLElement, writes, scrollTo }
	}

	const positional = (n: number) => ({ count: n, at: (i: number) => ({ key: `k${i}` }), indexOf: (k: string) => Number(k.slice(1)), estimate: 30 })
	it.each([
		['a list', 3000, 45_000, false],
		['a positional list', 3000, 45_000, true],
		['a positional list taller than MAX_SCROLL', 1_000_000, 4_000_000, true],
	] as const)('anchored over %s: after a jump the drawn rows stay put as they are measured, and the scroll position is never set', (_, n, jump, isPositional) => {
		setup()
		const list = items(n)
		const win = new RowWindow(() => (isPositional ? [] : list), () => 30, { overscan: 200, anchor: true, positional: () => (isPositional ? positional(n) : null) })
		const view = 600
		const sc = scroller(view)
		win.scroller(sc.el)
		expect(sc.el.style.overflowAnchor).toBe('none')
		// Rows wrap onto one to three lines: every one is taller than the estimate or as tall.
		const heightOf = (key: string) => [30, 52, 74][Number(key.slice(1)) % 3]
		/** Where each drawn row sits in the scroller's content, as the browser lays it out. */
		const placed = () => {
			const r = win.range
			const at = new Map<string, number>()
			let y = r.top
			for (const it of win.visible) at.set(it.key, y), (y += heightOf(it.key))
			return at
		}
		sc.scrollTo(jump)
		const els = new Map<string, HTMLElement>()
		for (let round = 0; round < 6; round++) {
			const before = placed()
			const drawn = win.visible.map((it) => it.key)
			for (const k of drawn) {
				if (!els.has(k)) els.set(k, el())
				win.measure(k)(els.get(k)!)
			}
			fire(drawn.map((k) => ({ el: els.get(k)!, h: heightOf(k) })))
			const after = placed()
			// The row in the middle of the screen is still drawn, where it was, and so is every other row still drawn.
			const middle = [...before].find(([k, y]) => y <= jump + view / 2 && y + heightOf(k) > jump + view / 2)![0]
			expect(after.has(middle), `round ${round}: ${middle} still drawn`).toBe(true)
			for (const [k, y] of before) if (after.has(k)) expect(after.get(k), `round ${round}, ${k}`).toBeCloseTo(y, 6)
		}
		expect(sc.writes).toEqual([])
	})

	it('anchored: scrolled back to the top past rows held in place, the rows move by the scroll alone and the first row starts the list', () => {
		setup()
		const win = new RowWindow(() => items(3000), () => 30, { overscan: 200, anchor: true })
		const sc = scroller(600)
		win.scroller(sc.el)
		// Every row the same height, so rows drawn for the first time at the top come in at the height counted for them.
		const heightOf = () => 52
		/** Where each drawn row is on the screen. */
		const onScreen = () => {
			const at = new Map<string, number>()
			let y = win.range.top - (sc.el as { scrollTop: number }).scrollTop
			for (const it of win.visible) at.set(it.key, y), (y += heightOf())
			return at
		}
		sc.scrollTo(450)
		// Taller than counted: the rows above the drawn ones count taller, and the drawn ones are held.
		const els = new Map<string, HTMLElement>()
		for (let fresh = win.visible.map((it) => it.key); fresh.length; fresh = win.visible.map((it) => it.key).filter((k) => !els.has(k))) {
			for (const k of fresh) els.set(k, el()), win.measure(k)(els.get(k)!)
			fire(fresh.map((k) => ({ el: els.get(k)!, h: heightOf() })))
		}
		const before = onScreen()
		const by = 450
		sc.scrollTo(0)
		const after = onScreen()
		expect(win.range.start).toBe(0)
		expect(win.range.top).toBe(0)
		for (const [k, y] of before) if (after.has(k)) expect(after.get(k), k).toBeCloseTo(y + by, 6)
	})
})
