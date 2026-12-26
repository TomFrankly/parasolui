// A view left for another and come back to is as it was left (parts/view-place): what was selected,
// the sub-items open, what Load more added, a calendar's month. Not where it was changed meanwhile,
// another row was opened, or the source is another. jsdom lays nothing out: where each layout is
// scrolled to is checked in a browser (apps/catalog/tests/view-tabs.spec.ts).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import ViewHost from '../ViewHost.svelte'
import { ViewModel } from '../view-model.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field, type ViewConfig } from '../core'
import { loadAll } from '../load-all'
import { comingBack, joinPlace, keepNote, keepPlace, ViewPlaces } from './view-place.svelte'

beforeAll(loadAll)
afterEach(cleanup)
vi.setConfig({ testTimeout: 20_000 })
if (!Element.prototype.animate) {
	Element.prototype.animate = function () {
		return { cancel() {}, finish() {}, finished: Promise.resolve(), onfinish: null, currentTime: 0, play() {}, pause() {} } as unknown as Animation
	}
}

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'parent', name: 'Parent', type: 'ref' },
	{ id: 'hours', name: 'Hours', type: 'number' },
	{ id: 'due', name: 'Due', type: 'date' },
]
const src = () => new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, hours: i, due: '2026-12-14', ...(i % 10 ? {} : { parent: null }), ...(i % 10 === 1 ? { parent: [`r${i - 1}`] } : {}) } })))

/** A host over views a and b of one source, on a. */
async function app(a: Partial<ViewConfig> = {}, source = src()) {
	const mk = (id: string, more: Partial<ViewConfig>) => {
		const v = $state({ ...makeView(source.fields, { id, kind: 'table' }), ...more })
		return v
	}
	const views = { a: mk('a', a), b: mk('b', { kind: 'list' }) }
	const { component, rerender } = render(ViewHost, { source, view: views.a, history: 'none' })
	const settle = async () => {
		await tick()
		flushSync()
	}
	const show = async (id: 'a' | 'b', more: Record<string, unknown> = {}) => {
		await rerender({ view: views[id], ...more })
		await settle()
	}
	const back = async (more?: Record<string, unknown>) => (await show('b'), await show('a', more))
	await settle()
	return { source, views, show, back, rerender, vm: () => (component as unknown as { model(): ViewModel }).model() }
}

describe('a view come back to', () => {
	it('has the rows that were selected, less any no longer in it, in another model', async () => {
		const { source, show, vm } = await app()
		const first = vm()
		first.sel.rows = ['r3', 'r5', 'r9']
		first.sel.rowAnchor = 'r5'
		await show('b')
		expect(vm().sel.rows).toEqual([])
		source.removeRows(['r5'])
		await show('a')
		expect(vm()).not.toBe(first)
		expect(vm().sel.rows).toEqual(['r3', 'r9'])
	})

	it('has every row selected but those left out, and the cell or range that was', async () => {
		const { back, vm } = await app()
		vm().sel.selectAllRows()
		vm().sel.pickRow('r4', 'toggle')
		const all = vm().sel.count
		expect(all).toBe(29)
		await back()
		expect(vm().sel.count).toBe(all)
		expect(vm().sel.isRow('r4')).toBe(false)
		vm().sel.clear()
		vm().sel.anchor = { row: 'r2', field: 'name' }
		vm().sel.focus = { row: 'r6', field: 'hours' }
		await back()
		expect([vm().sel.anchor, vm().sel.focus]).toEqual([{ row: 'r2', field: 'name' }, { row: 'r6', field: 'hours' }])
		expect(vm().sel.editing).toBeNull()
	})

	it('takes no focus and is selected again only once', async () => {
		const { back, vm } = await app()
		vm().sel.rows = ['r3']
		await back()
		expect(document.activeElement).toBe(document.body)
		vm().sel.clear()
		await back()
		expect(vm().sel.rows).toEqual([])
	})

	it('has its sub-items open and what Load more added', async () => {
		const { back, vm } = await app({ subitems: { field: 'parent' }, loadLimit: 5 })
		vm().toggleOpen('r0')
		await fireEvent.click(screen.getByTestId('load-more'))
		flushSync()
		const was = [...vm().result.rows]
		expect(was).toContain('r1')
		expect(was.length).toBeGreaterThan(10)
		await back()
		expect(vm().result.rows).toEqual(was)
		// Pressed again, it goes on from there.
		await fireEvent.click(screen.getByTestId('load-more'))
		flushSync()
		expect(vm().result.rows.length).toBe(was.length + 5)
		await back()
		expect(vm().result.rows.length).toBe(was.length + 5)
	})

	it('has the month a calendar was on', async () => {
		const { back } = await app({ kind: 'calendar', calendar: { field: 'due' } } as Partial<ViewConfig>)
		const label = () => document.querySelector('.dv-cal[aria-label], .dv-cal [aria-label*=", by"]')?.getAttribute('aria-label')
		const today = label()
		expect(today).toBeTruthy()
		await fireEvent.click(screen.getByLabelText('Next month'))
		flushSync()
		const next = label()
		expect(next).not.toBe(today)
		await back()
		expect(label()).toBe(next)
	})

	it.each<[string, (v: ViewConfig) => void]>([
		['sorted', (v) => (v.sorts = [{ field: 'hours', dir: 'desc' }])],
		['filtered', (v) => (v.filters = [{ id: 'f', field: 'hours', op: 'gt', value: 2 }])],
		['searched', (v) => (v.search = 'Row')],
		['another layout', (v) => (v.kind = 'gallery')],
	])('starts as a new one where it is %s meanwhile', async (_, change) => {
		const { views, show, vm } = await app()
		vm().sel.rows = ['r3']
		await show('b')
		change(views.a)
		await show('a')
		expect(vm().sel.rows).toEqual([])
		expect(comingBack(vm())).toBe(false)
	})

	it('leaves it to a row opened meanwhile, by the app or in the other view', async () => {
		const { show, back, vm } = await app()
		vm().sel.rows = ['r3']
		await show('b')
		vm().open('r8')
		await show('a')
		expect([vm().opened, vm().sel.rows]).toEqual(['r8', []])
		// The same one still open keeps it.
		vm().sel.rows = ['r4']
		await back()
		expect([vm().opened, vm().sel.rows]).toEqual(['r8', ['r4']])
		await back({ opened: 'r7' })
		expect([vm().opened, vm().sel.rows]).toEqual(['r7', []])
	})

	it('goes by the first item to show, not a heading held over it', () => {
		const source = src()
		const places = new ViewPlaces()
		const model = () => new ViewModel(source, makeView(source.fields, { id: 'v' }))
		const box = (el: HTMLElement, top: number, height: number) => ((el.getBoundingClientRect = () => new DOMRect(0, top, 100, height)), el)
		/** What the list is sent to on the way back, left with these at these heights, px from its top. */
		const sentTo = (items: [name: string, top: number][]) => {
			const sc = box(document.createElement('div'), 0, 300)
			Object.defineProperty(sc, 'clientHeight', { value: 300 })
			sc.scrollTop = 500
			for (const [name, top] of items) {
				const el = box(document.createElement('div'), top, 40)
				if (name === name.toUpperCase()) (el.className = 'head'), (el.dataset.group = name)
				else el.dataset.rowId = name
				sc.append(el)
			}
			const toKey = vi.fn()
			const win = { toKey, measureNow: () => false, startLike: () => {}, putAt: () => false, averages: new Map(), keyIndex: () => 0, at: () => ({ key: '' }), count: 1, element: sc }
			const how = () => ({ win, keys: (id: string, group: string | null) => [id || group!], heads: '.head' })
			const [was, now] = [model(), model()]
			const off = $effect.root(() => void keepPlace(() => was, 'list', how)(sc))
			places.leave(source, was)
			off()
			places.back(source, now, null)
			keepPlace(() => now, 'list', how)
			return toKey.mock.calls[0]?.slice(0, 2)
		}
		// In its own place, over its rows.
		expect(sentTo([['a', -60], ['B', -20], ['b', 20]])).toEqual(['B', 20])
		// Held at the top, a row partly under it.
		expect(sentTo([['A', 0], ['a', -30], ['b', 10], ['c', 50]])).toEqual(['a', 30])
		// Pushed off by the next group's.
		expect(sentTo([['A', -24], ['a', -64], ['B', 16], ['b', 56]])).toEqual(['B', -16])
	})

	it('starts each column that scrolls with others where its own first item was', () => {
		const source = src()
		const places = new ViewPlaces()
		const [was, now] = [new ViewModel(source, makeView(source.fields, { id: 'v' })), new ViewModel(source, makeView(source.fields, { id: 'v' }))]
		const box = (el: HTMLElement, top: number, height: number) => ((el.getBoundingClientRect = () => new DOMRect(0, top, 100, height)), el)
		const sc = box(document.createElement('div'), 0, 300)
		Object.defineProperty(sc, 'clientHeight', { value: 300 })
		sc.scrollTop = 5000
		// Two columns of group A come in from above; one of group B, which shows b too, starts on the screen.
		const column = (group: string, top: number, items: [id: string, top: number][]) => {
			const col = box(document.createElement('div'), top, 5400)
			const side = document.createElement('div')
			side.append(col)
			box(side, top, 5400)
			col.append(Object.assign(box(document.createElement('div'), top, 0), { className: 'dv-origin' }))
			// The height of what's above the first of them, 12px over it.
			if (items[0][1] > top) col.append(box(document.createElement('div'), top, items[0][1] - top - 12))
			for (const [id, y] of items) {
				const el = box(document.createElement('div'), y, 100)
				el.dataset.rowId = id
				el.dataset.group = group
				col.append(el)
			}
			sc.append(side)
		}
		column('A', -5000, [['a', -120], ['b', -20], ['c', 80]])
		column('A', -5000, [['d', -70], ['e', 30]])
		column('B', 250, [['b', 250]])
		const off = $effect.root(() => void keepPlace(() => was, 'columns', () => ({}))(sc))
		places.leave(source, was)
		off()
		places.back(source, now, null)
		const joined = (group: string, ids: string[]) => {
			const win = { toKey: vi.fn(), putAt: vi.fn((_: string, top: (now: number) => number, _drawn?: number) => top(0) > 0), measureNow: () => false, startLike: () => {}, averages: new Map(), keyIndex: (k: string) => ids.indexOf(k), at: () => ({ key: '' }), count: ids.length, element: sc }
			joinPlace(() => now, 'columns', win, (id, g) => (g === null || g === group ? [id] : []), () => undefined)
			return [win.putAt.mock.calls.map(([key, top, drawn]) => [key, top(0), drawn]), win.toKey.mock.calls]
		}
		expect(joined('A', ['x', 'a', 'b', 'c'])).toEqual([[['a', 4868, 3]], [['a', 120]]])
		expect(joined('A', ['y', 'z', 'd', 'e'])).toEqual([[['d', 4918, 2]], [['d', 70]]])
		expect(joined('B', ['b'])).toEqual([[], []])
	})

	describe('on its way back', () => {
		let frames: FrameRequestCallback[] = []
		let now = 0
		beforeEach(() => {
			frames = []
			now = 0
			vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f))
			vi.stubGlobal('cancelAnimationFrame', () => {})
			vi.spyOn(performance, 'now').mockImplementation(() => now)
		})
		afterEach(() => {
			vi.unstubAllGlobals()
			vi.restoreAllMocks()
		})
		const frame = async () => {
			now += 16
			for (const f of frames.splice(0)) f(now)
			await tick()
		}
		/** A list of rows 40px tall in a scroller 300px tall, `extra` taller above them. */
		const list = (extra = { px: 0 }) => {
			const sc = document.createElement('div')
			sc.getBoundingClientRect = () => new DOMRect(0, 0, 100, 300)
			Object.defineProperties(sc, { clientHeight: { value: 300 }, scrollHeight: { value: 4000 } })
			for (let i = 0; i < 30; i++) {
				const el = sc.appendChild(document.createElement('div'))
				el.dataset.rowId = `r${i}`
				el.getBoundingClientRect = () => new DOMRect(0, extra.px + i * 40 - sc.scrollTop, 100, 40)
			}
			return sc
		}
		/** Left at row 10, and come back to with 200px more above the rows. */
		const returned = async () => {
			const source = src()
			const places = new ViewPlaces()
			const model = () => new ViewModel(source, makeView(source.fields, { id: 'v' }))
			const [was, vm] = [model(), model()]
			const old = list()
			old.scrollTop = 410
			const off = $effect.root(() => void keepPlace(() => was, 'list', () => ({}))(old))
			places.leave(source, was)
			off()
			places.back(source, vm, null)
			const extra = { px: 200 }
			const sc = document.body.appendChild(list(extra))
			$effect.root(() => void keepPlace(() => vm, 'list', () => ({}))(sc))
			await tick()
			expect(sc.scrollTop).toBe(610)
			expect(comingBack(vm)).toBe(true)
			return { sc, vm, extra }
		}

		it('stays with its row as what is above it changes height, until it has been still', async () => {
			const { sc, vm, extra } = await returned()
			extra.px = 260
			await frame()
			expect(sc.scrollTop).toBe(670)
			for (let i = 0; i < 12; i++) await frame()
			expect(comingBack(vm)).toBe(false)
		})

		it.each<[string, (sc: HTMLElement) => void]>([
			['a key', () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))],
			['a press', (sc) => sc.dispatchEvent(new Event('pointerdown'))],
			['a wheel', (sc) => sc.dispatchEvent(new Event('wheel'))],
			['the app\u2019s own scroll', (sc) => ((sc.scrollTop = 90), sc.dispatchEvent(new Event('scroll')))],
		])('is let go of by %s', async (_, act) => {
			const { sc, vm, extra } = await returned()
			act(sc)
			const at = sc.scrollTop
			expect(comingBack(vm)).toBe(false)
			extra.px = 500
			for (let i = 0; i < 3; i++) await frame()
			expect(sc.scrollTop).toBe(at)
		})

		it('is let go of in the end while something in it keeps changing by itself', async () => {
			const { sc, vm } = await returned()
			let n = 0
			while (comingBack(vm) && n < 1000) {
				;(sc.children[3] as HTMLElement).style.opacity = String(++n % 2)
				await frame()
			}
			expect(now).toBeLessThan(2200)
			expect(now).toBeGreaterThan(1500)
		})

		it('evens a column once where two of the old ones are in it now, and not while it is being drawn', async () => {
			const source = src()
			const places = new ViewPlaces()
			const model = () => new ViewModel(source, makeView(source.fields, { id: 'v' }))
			const [was, vm] = [model(), model()]
			const box = (el: HTMLElement, top: number, height: number) => ((el.getBoundingClientRect = () => new DOMRect(0, top, 100, height)), el)
			const wall = (columns: [id: string, top: number][][]) => {
				const sc = box(document.createElement('div'), 0, 300)
				Object.defineProperties(sc, { clientHeight: { value: 300 }, scrollHeight: { value: 9000 } })
				sc.scrollTop = 5000
				const all = box(sc.appendChild(document.createElement('div')), -5000, 9000)
				for (const items of columns) {
					const col = box(all.appendChild(document.createElement('div')), -5000, 9000)
					col.append(Object.assign(box(document.createElement('div'), -5000, 0), { className: 'dv-origin' }))
					for (const [id, y] of items) {
						const el = box(col.appendChild(document.createElement('div')), y, 100)
						el.dataset.rowId = id
					}
				}
				return sc
			}
			const old = wall([[['r1', -20], ['r2', 90]], [['r3', -60], ['r4', 50]], [['r5', -80], ['r6', 30]]])
			const off = $effect.root(() => void keepPlace(() => was, 'wall', () => ({}))(old))
			places.leave(source, was)
			off()
			places.back(source, vm, null)
			// Two columns now: the first has what the first two had.
			const sc = wall([[['r1', -20], ['r3', 90], ['r2', 200], ['r4', 310]], [['r5', 10], ['r6', 120]]])
			const cols = [['r1', 'r3', 'r2', 'r4'], ['r5', 'r6']].map((ids, i) => {
				const putAt = vi.fn((_: string, _top: (now: number) => number) => true)
				joinPlace(() => vm, 'wall', { toKey: () => {}, putAt, measureNow: () => false, startLike: () => {}, averages: new Map(), keyIndex: (k: string) => ids.indexOf(k), at: () => ({ key: '' }), count: ids.length, element: sc }, (id) => [id], () => sc.firstElementChild!.children[i] as HTMLElement)
				putAt.mockClear()
				return putAt
			})
			$effect.root(() => void keepPlace(() => vm, 'wall', () => ({}))(sc))
			expect(cols.map((c) => c.mock.calls.length)).toEqual([0, 0])
			for (let i = 0; i < 3; i++) await frame()
			// The first goes by the scroll itself, whose row is the first of these.
			expect([...new Set(cols[0].mock.calls.map(([key]) => key))]).toEqual(['r1'])
			expect([...new Set(cols[1].mock.calls.map(([key]) => key))]).toEqual(['r5'])
		})
	})

	it('is kept for the last 50 views left, and not for one put back as it opens', () => {
		const source = src()
		const places = new ViewPlaces()
		const model = (i: number) => new ViewModel(source, makeView(source.fields, { id: `v${i}` }))
		const left = Array.from({ length: 51 }, (_, i) => model(i))
		for (const vm of left) {
			keepNote(() => vm, 'day', () => vm.view.id)
			places.leave(source, vm)
		}
		const back = (i: number) => {
			const vm = model(i)
			places.back(source, vm, null)
			return keepNote(() => vm, 'day', () => '')
		}
		expect([0, 1, 50].map(back)).toEqual([null, 'v1', 'v50'])
		expect(comingBack(left[1])).toBe(false)
	})

	it('is kept for its own source only', async () => {
		const { source, views, show, rerender, vm } = await app()
		vm().sel.rows = ['r3']
		await show('b')
		await rerender({ source: src(), view: views.a })
		expect(vm().sel.rows).toEqual([])
		await rerender({ source, view: views.b })
		await show('a')
		expect(vm().sel.rows).toEqual(['r3'])
	})
})
