// The calendar keeps the events, bars and weeks a change didn't touch: after any change it shows what
// a calendar drawn new from the same rows shows, and what reads as it did is the same object.
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { addDays, todayKey } from '@parasolui/ui/date-picker'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'
import { keepBars, keepEvents, perPlace } from './keep'
import { layWeek, type CalEvent } from './place'

beforeAll(loadAll)
afterEach(cleanup)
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

for (const span of ['month', 'week'] as const)
	it(`shows what one drawn new shows after every change (${span})`, async () => {
		const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, when: date(), till: rnd(3) ? null : date() } })))
		const view = $state(makeView(source.fields, { kind: 'calendar' }))
		view.calendar = { field: 'when', end: 'till', span, titleLines: rnd(2) ? 'auto' : 1 } as typeof view.calendar
		const kept = render(ViewHost, { source, view })
		const shows = (root: HTMLElement) =>
			[...root.querySelectorAll<HTMLElement>('[data-testid="calendar"] *')]
				.filter((el) => !el.closest('svg'))
				.map((el) => `${el.tagName} ${el.className} ${el.getAttribute('style') ?? ''} ${el.dataset.rowId ?? ''} ${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('aria-selected') ?? ''} ${[...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('')}`)
		for (let step = 0; step < 45; step++) {
			const id = source.rows[rnd(source.rows.length)]
			const what = ['date', 'date', 'end', 'title', 'add', 'remove', 'move', 'hide', 'undo', 'weekends'][rnd(10)]
			if (what === 'date') source.write([{ row: id, field: 'when', value: date() }], 'Date')
			else if (what === 'end') source.write([{ row: id, field: 'till', value: date() }], 'End')
			else if (what === 'title') source.write([{ row: id, field: 'name', value: `new ${step}` }], 'Name')
			else if (what === 'add') source.addRow(rnd(source.rows.length))
			else if (what === 'remove') source.rows.length > 20 && source.removeRows([id])
			else if (what === 'move') source.moveRows([id], rnd(source.rows.length))
			else if (what === 'hide') view.hiddenRows = view.hiddenRows.length ? [] : [id]
			else if (what === 'undo') source.undo()
			else view.calendar = { ...view.calendar!, weekends: view.calendar!.weekends === false }
			flushSync()
			const fresh = render(ViewHost, { source, view: $state.snapshot(view) as typeof view })
			flushSync()
			expect(shows(kept.container), `step ${step}: ${what}`).toEqual(shows(fresh.container))
			fresh.unmount()
		}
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
