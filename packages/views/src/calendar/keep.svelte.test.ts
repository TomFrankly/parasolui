// The calendar keeps the events, bars and weeks a change didn't touch: after any change it shows what
// a calendar drawn new from the same rows shows, and what reads as it did is the same object.
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { addDays, todayKey } from '@parasolui/ui/date-picker'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'
import { keepBars, keepEvents, perPlace } from './keep'
import { layWeek, type CalEvent } from './place'

// The clock stands still, or a minute that passes between the two moves the line at the time now; on
// one day, or the rows made from it are others tomorrow.
beforeAll(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-12T10:20') })
	return loadAll()
})
afterAll(() => void vi.useRealTimers())
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})
vi.setConfig({ testTimeout: 60_000 })

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'when', name: 'When', type: 'date' },
	{ id: 'till', name: 'Till', type: 'date' },
]
let seed = 11
const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
const day = () => addDays(todayKey(), rnd(70) - 35)
const date = () => [null, day(), `${day()}T${String(rnd(24)).padStart(2, '0')}:${rnd(2) ? '00' : '30'}`, 'soon'][rnd(12) ? 1 + rnd(2) : rnd(4)]

/** Sizes, which jsdom hasn't any of: a bar on Auto as tall as its title is long and its days are few. Gives what tells each ResizeObserver to look again. */
function sizes() {
	const all = new Set<() => void>()
	vi.stubGlobal(
		'ResizeObserver',
		class {
			#on = new Set<Element>()
			constructor(cb: ResizeObserverCallback) {
				all.add(() => this.#on.size && cb([...this.#on].map((target) => ({ target }) as ResizeObserverEntry), this))
			}
			observe = (el: Element): void => void this.#on.add(el)
			unobserve = (el: Element): void => void this.#on.delete(el)
			disconnect = () => this.#on.clear()
		},
	)
	vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
		if (this.classList.contains('dv-cal-week')) return 170
		if (this.classList.contains('dv-cal-probe')) return 22
		const slot = this.closest<HTMLElement>('.dv-cal-measure .dv-cal-slot')
		return slot ? 20 + 14 * (([...slot.textContent!].reduce((a, c) => a + c.charCodeAt(0), 0) % 4) + (slot.style.getPropertyValue('--span') === '1' ? 1 : 0)) : 0
	})
	return () => {
		for (let i = 0; i < 3; i++) {
			flushSync()
			for (const look of all) look()
		}
		flushSync()
	}
}

for (const [span, sidebar, titleLines] of [['month', false, 1], ['week', false, 'auto'], ['month', true, 2], ['month', false, 'auto']] as const)
	it(`shows what one drawn new shows after every change (${span}, ${titleLines} title lines${sidebar ? ', the list of every row beside it' : ''})`, async () => {
		const settle = sizes()
		const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, when: date(), till: rnd(3) ? null : date() } })))
		const view = $state(makeView(source.fields, { kind: 'calendar' }))
		view.calendar = { field: 'when', end: 'till', span, sidebar, titleLines } as typeof view.calendar
		const kept = render(ViewHost, { source, view })
		const shows = (root: HTMLElement) =>
			[...root.querySelectorAll<HTMLElement>('[data-testid="calendar"] *')]
				.filter((el) => !el.closest('svg, .dv-cal-measure'))
				.map((el) => `${el.tagName} ${[...el.classList].sort().join(' ')} ${el.getAttribute('style') ?? ''} ${el.dataset.rowId ?? ''} ${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('aria-selected') ?? ''} ${[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('')}`)
		for (let step = 0; step < 25; step++) {
			const id = source.rows[rnd(source.rows.length)]
			const what = ['date', 'date', 'end', 'title', 'add', 'remove', 'move', 'hide', 'undo', 'weekends'][rnd(10)]
			if (what === 'date') source.write([{ row: id, field: 'when', value: date() }], 'Date')
			else if (what === 'end') source.write([{ row: id, field: 'till', value: date() }], 'End')
			else if (what === 'title') source.write([{ row: id, field: 'name', value: `new ${step}` }], 'Name')
			else if (what === 'add') source.addRow(rnd(source.rows.length))
			else if (what === 'remove') source.rows.length > 15 && source.removeRows([id])
			else if (what === 'move') source.moveRows([id], rnd(source.rows.length))
			else if (what === 'hide') view.hiddenRows = view.hiddenRows.length ? [] : [id]
			else if (what === 'undo') source.undo()
			else view.calendar = { ...view.calendar!, weekends: view.calendar!.weekends === false }
			const fresh = render(ViewHost, { source, view: $state.snapshot(view) as typeof view })
			settle()
			expect(shows(kept.container), `step ${step}: ${what}`).toEqual(shows(fresh.container))
			fresh.unmount()
		}
	})

it('a week two months share keeps its events\' heights on Auto, wherever it is in the next month', () => {
	const settle = sizes()
	// Both months show the week of March 29: March's last and April's first.
	const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 4 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, when: `2026-0${i % 2 ? '3-31' : '4-01'}`, till: null } })))
	const view = $state(makeView(source.fields, { kind: 'calendar' }))
	view.calendar = { field: 'when', end: 'till', span: 'month', titleLines: 'auto' } as typeof view.calendar
	const { getByTestId } = render(ViewHost, { source, view })
	settle()
	const tops = () => [...document.querySelector('[data-day="2026-03-31"]')!.closest('.dv-cal-week')!.querySelectorAll<HTMLElement>('.dv-cal-slot')].map((el) => el.getAttribute('style'))
	const [was, at] = [tops(), () => [...document.querySelectorAll('.dv-cal-week')].findIndex((w) => w.querySelector('[data-day="2026-03-31"]'))]
	expect(new Set(was).size).toBe(2)
	expect(at()).toBe(4)
	// The bars stay drawn at their size, so nothing measures them again.
	getByTestId('calendar-next').click()
	flushSync()
	expect(at()).toBe(0)
	expect(tops()).toEqual(was)
})

const event = (id: string, start: string, time: string | null = null): CalEvent => ({ id, start, end: start, time: time ? new Date(`${start}T${time}`) : null, endTime: null })

it('keeps the list when every event reads as it did, and each event that does when one changed', () => {
	const was = [event('a', '2026-03-02'), event('b', '2026-03-03', '09:00'), event('c', '2026-03-04')]
	const again = () => was.map((e) => ({ ...e, time: e.time && new Date(e.time) }))
	expect(keepEvents(was, again())).toBe(was)
	const moved = again()
	moved[1] = event('b', '2026-03-03', '09:30')
	const now = keepEvents(was, moved)
	expect(now).toEqual(moved)
	expect(now.map((e, i) => e === was[i])).toEqual([true, false, true])
	// One put before them, one gone, two trading places: the same events, in the new order.
	expect(keepEvents(was, [event('z', '2026-03-01'), ...again()]).slice(1).every((e, i) => e === was[i])).toBe(true)
	expect(keepEvents(was, again().slice(1))).toEqual(was.slice(1))
	const traded = again().reverse()
	expect(keepEvents(was, traded)).not.toBe(was)
	expect(keepEvents(was, traded)).toEqual(traded)
	expect(keepEvents([], [])).toEqual([])
})

it('keeps a bar only while it sits where it did, and a week only while all it was laid from is the same', () => {
	const week = Array.from({ length: 7 }, (_, i) => `2026-03-0${i + 1}`)
	const [a, b] = [event('a', '2026-03-02'), event('b', '2026-03-02')]
	const was = layWeek(week, [a, b], 5)
	expect(keepBars(was, layWeek(week, [a, b], 5)).bars).toBe(was.bars)
	const now = keepBars(was, layWeek(week, [b, a], 5))
	expect(now).toEqual(layWeek(week, [b, a], 5))
	expect(now.bars.some((x) => was.bars.includes(x))).toBe(false)
	const place = perPlace<object>()
	const first = place(0, [week, 2], () => ({}))
	expect(place(0, [week, 2], () => ({}))).toBe(first)
	expect(place(1, [week, 2], () => ({}))).not.toBe(first)
	expect(place(0, [week, 3], (w) => ({ w }))).toEqual({ w: first })
	expect(place(0, [week], () => ({}))).not.toBe(first)
})
