// RowWindow (@parasolui/ui/list): which items to draw and how tall the gaps are, from estimates
// until items are measured; short lists draw everything; pinned items stay drawn.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RowWindow } from './row-window.svelte'

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}` }))

describe('RowWindow', () => {
	it('draws every item at or under the threshold', () => {
		const list = items(150)
		const win = new RowWindow(() => list, () => 20)
		expect(win.on).toBe(false)
		expect(win.range).toEqual({ start: 0, end: 150, top: 0, bottom: 0 })
	})

	it('draws only the items near the screen under the threshold too while `windowed` gives true', () => {
		const list = items(120)
		const win = new RowWindow(() => list, () => 20, { overscan: 100, windowed: () => true })
		expect(win.on).toBe(true)
		win.viewH = 400
		win.scrollTop = 1000
		const r = win.range
		expect(r.end - r.start).toBeLessThan(40)
		expect(r.top + (r.end - r.start) * 20 + r.bottom).toBe(120 * 20)
		expect(new RowWindow(() => list, () => 20, { windowed: () => false }).on).toBe(false)
	})

	it('draws only the items near the screen, with gaps for the rest', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 100 })
		win.viewH = 400
		win.scrollTop = 4000
		const r = win.range
		expect(win.on).toBe(true)
		// 4000 − 100 … 4000 + 400 + 100 at 20 px an item.
		expect(r.start).toBe(195)
		expect(r.end).toBe(226)
		expect(r.top).toBe(r.start * 20)
		expect(r.bottom).toBe((1000 - r.end) * 20)
		expect(win.visible.length).toBe(r.end - r.start)
	})

	it('keeps pinned items drawn wherever the view is', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 0, pins: () => ['k900', null] })
		win.viewH = 200
		win.scrollTop = 0
		expect(win.range.start).toBe(0)
		expect(win.range.end).toBe(901)
	})

	it('starts at an item it was sent to before it was drawn, unless its scroller has moved', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 0 })
		win.toKey('nowhere', 0)
		expect(win.scrollTop).toBe(0)
		win.toKey('k500', 7)
		expect(win.range.start).toBe(500)
		const el = document.createElement('div')
		win.scroller(el)
		expect(el.scrollTop).toBe(500 * 20 + 7)
		// Only as it's first drawn.
		el.scrollTop = 0
		win.scroller(el)
		expect(el.scrollTop).toBe(0)
		const other = new RowWindow(() => list, () => 20)
		other.toKey('k500', 7)
		el.scrollTop = 40
		other.scroller(el)
		expect([el.scrollTop, other.scrollTop]).toEqual([40, 40])
	})

	for (const anchor of [false, true])
		it(`takes in the drawn items' heights when asked, so where it's sent goes by them${anchor ? ' (anchored)' : ''}`, () => {
			const list = items(1000)
			const win = new RowWindow(() => list, () => 20, { overscan: 0, anchor })
			win.toKey('k500', 0)
			const el = document.createElement('div')
			win.scroller(el)
			const rowOf = (i: number, height: number) => {
				const row = document.createElement('div')
				row.getBoundingClientRect = () => ({ height }) as DOMRect
				return { row, stop: win.measure(`k${i}`)(row) }
			}
			const drawn = [500, 501, 502].map((i) => rowOf(i, 50))
			expect(win.measureNow()).toBe(true)
			win.toKey('k500', 0)
			// The undrawn ones are as tall as those measured, on average.
			expect([el.scrollTop, win.scrollTop, win.range.start]).toEqual([25_000, 25_000, 500])
			expect(win.measureNow()).toBe(false)
			// Ahead of a scroller that isn't tall enough for it yet, until that scrolls.
			let most = 26_000
			let y = el.scrollTop
			Object.defineProperty(el, 'scrollTop', { get: () => y, set: (v: number) => (y = Math.min(v, most)) })
			win.toKey('k700', 0, true)
			expect([el.scrollTop, win.scrollTop, win.range.start]).toEqual([26_000, 35_000, 700])
			most = Infinity
			win.toKey('k700', 0)
			expect([el.scrollTop, win.scrollTop]).toEqual([35_000, 35_000])
			// One no longer drawn is asked nothing.
			drawn[0].stop?.()
			drawn[0].row.getBoundingClientRect = () => ({ height: 90 }) as DOMRect
			expect(win.measureNow()).toBe(false)
			expect(new RowWindow(() => list, () => 20, { fixed: () => true }).measureNow()).toBe(false)
		})

	it('counts items as tall as another window found them, until its own are measured', () => {
		const list = items(1000)
		const el = document.createElement('div')
		const drawn = (win: RowWindow<{ key: string }>, i: number, height: number) => {
			const row = document.createElement('div')
			row.getBoundingClientRect = () => ({ height }) as DOMRect
			win.measure(`k${i}`)(row)
		}
		const first = new RowWindow(() => list, () => 20, { overscan: 0 })
		first.scroller(el)
		drawn(first, 0, 50)
		first.measureNow()
		expect(first.offsets[1000]).toBe(50_000)
		const again = new RowWindow(() => list, () => 20, { overscan: 0 })
		// Read before it's told, as a layout may.
		expect(again.offsets[1000]).toBe(20_000)
		again.startLike(first.averages)
		expect(again.offsets[1000]).toBe(50_000)
		again.toKey('k500', 0)
		expect(again.range.start).toBe(500)
		again.scroller(document.createElement('div'))
		drawn(again, 0, 30)
		drawn(again, 1, 30)
		again.measureNow()
		expect(again.offsets[1000]).toBe(30_000)
		// Too late: it goes by its own.
		again.startLike(first.averages)
		expect(again.offsets[1000]).toBe(30_000)
	})

	it('puts an item where it was by the height of the ones not drawn yet', () => {
		const at = (i: number) => ({ key: `k${i}` })
		const whole = { count: 1000, at, indexOf: (k: string) => Number(k.slice(1)), estimate: 20 }
		for (const mode of ['whole', 'positional'] as const) {
			const win = new RowWindow(() => [], () => 0, { overscan: 0, [mode]: () => whole })
			win.scroller(document.createElement('div'))
			const drawn = (i: number, height: number) => {
				const row = document.createElement('div')
				row.getBoundingClientRect = () => ({ height }) as DOMRect
				win.measure(`k${i}`)(row)
			}
			const where = (key: string) => {
				let y = 0
				win.putAt(key, (now) => ((y = now), now))
				return y
			}
			expect(win.putAt('k100', () => 5000, 2)).toBe(true)
			expect(where('k100')).toBe(5000)
			expect(win.putAt('k100', () => 5000)).toBe(false)
			// The ones drawn there don't move it again; one above it that's drawn keeps its own height.
			drawn(100, 90)
			drawn(101, 90)
			win.measureNow()
			expect(where('k100')).toBe(5000)
			drawn(50, 149)
			win.measureNow()
			expect(where('k100')).toBeCloseTo(99 * 50 + 149)
			expect(win.putAt('k100', (now) => now - 99)).toBe(true)
			expect(where('k100')).toBeCloseTo(5000)
			// Nothing above it, nothing there, or no room.
			expect(win.putAt('k0', () => 40)).toBe(false)
			expect(win.putAt('gone', () => 40)).toBe(false)
			expect(win.putAt('k100', () => 10)).toBe(false)
			// Nor further than its items could reach, however often it's asked.
			for (let i = 0; i < 100; i++) win.putAt('k100', (now) => now + 5000)
			expect(where('k100')).toBeLessThan(100 * 8 * 149)
		}
	})

	it('leaves scroll anchoring off on a scroller where something else has turned it off', () => {
		const list = items(1000)
		const el = document.createElement('div')
		el.style.overflowAnchor = 'none'
		new RowWindow(() => list, () => 20).scroller(el)
		expect(el.style.overflowAnchor).toBe('none')
		el.style.overflowAnchor = 'auto'
		new RowWindow(() => list, () => 20).scroller(el)
		expect(el.style.overflowAnchor).toBe('')
	})

	it('finds the item at a height', () => {
		const list = items(500)
		const win = new RowWindow(() => list, (it) => (it.key === 'k0' ? 40 : 20))
		expect(win.indexAt(0)).toBe(0)
		expect(win.indexAt(39)).toBe(0)
		expect(win.indexAt(40)).toBe(1)
		expect(win.indexAt(60)).toBe(2)
		expect(win.indexAt(1e9)).toBe(499)
	})

	it('draws a far pin on its own in `parts`, with gaps, not the items between', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 0, pins: () => ['k900'] })
		win.viewH = 200
		win.scrollTop = 0
		const parts = win.parts
		const drawn = parts.flatMap((p) => ('item' in p ? [p.key] : []))
		expect(drawn).toEqual([...Array.from({ length: 11 }, (_, i) => `k${i}`), 'k900'])
		const gaps = parts.flatMap((p) => ('gap' in p ? [p.gap] : []))
		expect(gaps).toEqual([(900 - 11) * 20, 99 * 20])
		// The same object for an item while it stays, so its row isn't woken.
		win.scrollTop = 20
		expect(win.parts.find((p) => p.key === 'k5')).toBe(parts.find((p) => p.key === 'k5'))
	})

	it('draws a far pin on its own in `drawn`, between the gaps of `range`, wherever the list is scrolled', () => {
		const list = items(5000)
		let pins = ['k900']
		const win = new RowWindow(() => list, () => 20, { overscan: 100, pins: () => pins })
		win.viewH = 400
		for (const [at, pin] of [
			[0, 'k900'],
			[17_900, 'k900'],
			[60_000, 'k900'],
			[99_600, 'k0'],
			[50_000, 'k4999'],
			[50_000, 'k2494'],
			[50_000, 'k2495'],
		] as const) {
			pins = [pin]
			win.scrollTop = at
			// Only the pins outside state changed: read again as a scroll would.
			win.scrollTop = at + 1
			const { drawn, range, near } = win
			// Never the items between: the ones near the screen, the pin, and at most a gap.
			expect(near.end - near.start).toBeLessThanOrEqual(32)
			expect(drawn.length).toBeLessThanOrEqual(34)
			// Each drawn item sits at its offset, and the whole is as tall as the list.
			let y = range.top
			for (const p of drawn) {
				if ('gap' in p) y += p.gap
				else expect([p.key, y]).toEqual([p.key, Number(p.key.slice(1)) * 20]), (y += 20)
			}
			expect(y + range.bottom).toBe(5000 * 20)
			const keys = drawn.flatMap((p) => ('item' in p ? [p.key] : []))
			expect(keys).toContain(pin)
			expect(new Set(keys).size).toBe(keys.length)
			for (let i = near.start; i < near.end; i++) expect(keys).toContain(`k${i}`)
		}
	})

	it('keeps the same list in `drawn` while what is drawn stays the same', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 100, pins: () => ['k3'] })
		win.viewH = 400
		win.scrollTop = 4000
		const d = win.drawn
		win.scrollTop = 4004
		expect(win.drawn).toBe(d)
		win.scrollTop = 4020
		expect(win.drawn).not.toBe(d)
		expect(win.drawn.find((p) => p.key === 'k3')).toBe(d.find((p) => p.key === 'k3'))
	})

	it('draws every item in `parts` under the threshold', () => {
		const list = items(10)
		const win = new RowWindow(() => list, () => 20)
		expect(win.parts.map((p) => p.key)).toEqual(list.map((l) => l.key))
	})

	it('keeps the same range and parts while a scroll stays inside the drawn rows', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 100 })
		win.viewH = 400
		win.scrollTop = 4000
		const r = win.range
		const v = win.visible
		const p = win.parts
		// 4 px on: still rows 195…226, so nothing that reads them wakes.
		win.scrollTop = 4004
		expect(win.range).toBe(r)
		expect(win.visible).toBe(v)
		expect(win.parts).toBe(p)
		win.scrollTop = 4020
		expect(win.range).not.toBe(r)
		expect(win.range.start).toBe(196)
	})

	describe('measured heights', () => {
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

		it('counts an undrawn item as the average of the drawn ones', () => {
			setup()
			const list = items(1000)
			const win = new RowWindow(() => list, () => 20)
			const drawn = list.slice(0, 10).map((it) => ({ el: el(), key: it.key }))
			for (const d of drawn) win.measure(d.key)(d.el)
			fire(drawn.map((d, i) => ({ el: d.el, h: i % 2 ? 30 : 40 })))
			expect(win.offsets[10]).toBe(350)
			expect(win.offsets[1000]).toBe(350 + 990 * 35)
		})

		it('keeps the whole height still as each new row is measured, until twice as many are', () => {
			setup()
			const list = items(1000)
			const win = new RowWindow(() => list, () => 20)
			const els = list.map(() => el())
			const draw = (a: number, b: number, h: (i: number) => number) => {
				for (let i = a; i < b; i++) win.measure(list[i].key)(els[i])
				fire(Array.from({ length: b - a }, (_, k) => ({ el: els[a + k], h: h(a + k) })))
			}
			draw(0, 20, () => 30)
			const total = win.offsets[1000]
			expect(total).toBe(1000 * 30)
			// Rows 20…39 come in at 40 px one by one: only their own heights move the total (+10
			// each), never the 960 rows not drawn yet.
			for (let i = 20; i < 39; i++) {
				draw(i, i + 1, () => 40)
				expect(win.offsets[1000]).toBe(total + (i - 19) * 10)
			}
			// The 40th: the average is taken again, (20×30 + 20×40) / 40 = 35.
			draw(39, 40, () => 40)
			expect(win.offsets[1000]).toBe(20 * 30 + 20 * 40 + 960 * 35)
		})
	})
})

describe('RowWindow.stays: the row a changed list keeps where it was', () => {
	const ids = Array.from({ length: 40 }, (_, i) => `r${i}`)
	const screen = [10, 11, 12, 13].map((index) => ({ id: `r${index}`, index }))
	const stays = (now: string[]) => RowWindow.stays(screen, ids, new Map(now.map((id, i) => [id, i])))?.id
	const without = (...gone: string[]) => ids.filter((id) => !gone.includes(id))

	it('is the first that’s still listed', () => {
		expect(stays(ids)).toBe('r10')
		expect(stays(['new', 'new too', ...ids])).toBe('r10')
		expect(stays(without('r10', 'r2'))).toBe('r11')
		expect(stays([...ids.slice(0, 11), 'between', ...ids.slice(11)])).toBe('r10')
	})
	it('is never one that moved itself, near or far', () => {
		expect(stays(['r10', ...without('r10')])).toBe('r11')
		expect(stays([...without('r10'), 'r10'])).toBe('r11')
		expect(stays(['r11', ...without('r11')])).toBe('r10')
		expect(stays(['r10', 'r11', ...without('r10', 'r11')])).toBe('r12')
	})
	it('is none in a list turned round, or with none of them left', () => {
		expect(stays([...ids].reverse())).toBeUndefined()
		expect(stays(ids.slice(20))).toBeUndefined()
		expect(stays([])).toBeUndefined()
	})
})
