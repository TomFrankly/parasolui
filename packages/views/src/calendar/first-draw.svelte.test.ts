// What a month measures and draws first. On Auto title lines it draws the lanes that fit with every bar
// as tall as its title makes it, measuring only the bars that could show, each once.
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { addDays, todayKey } from '@parasolui/ui/date-picker'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'
import { fitLanes, laneTops, type Bar } from './place'

// On one day: how many weeks a month has, and which days share one, change with it.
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

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'when', name: 'When', type: 'date' },
]
const WEEK = 600
const heightOf = (row: number) => 20 + ((row * 13) % 60)

it('fits a full day’s lanes by the heights of the bars that could show, each measured once', async () => {
	// Six weeks share the window's height, the bars over them taking a little of it.
	vi.stubGlobal('innerHeight', 6 * WEEK + 200)
	const read = new Map<string, number>()
	vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
		if (this.classList.contains('dv-cal-week')) return WEEK
		if (this.classList.contains('dv-cal-probe')) return 22
		if (!this.closest('.dv-cal-measure')) return 0
		const title = this.textContent!.trim()
		read.set(title, (read.get(title) ?? 0) + 1)
		return heightOf(Number(title.replace(/\D/g, '')))
	})
	const today = todayKey()
	const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 400 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, when: i % 40 ? today : addDays(today, 1) } })))
	const view = $state(makeView(source.fields, { kind: 'calendar' }))
	view.calendar = { field: 'when', span: 'month', titleLines: 'auto' } as typeof view.calendar
	render(ViewHost, { source, view })
	flushSync()
	await tick()
	const on = (day: string) => [...document.querySelectorAll<HTMLElement>(`[data-day="${day}"] .dv-cal-slot`)].map((el) => [el.textContent!.trim(), el.style.top])
	const check = () => {
		// Every row of the day in its own lane, all their heights known. The next day's rows share the first lanes.
		const [here, next] = [today, addDays(today, 1)].map((d) => source.rows.filter((id) => source.cell(id, 'when').value === d))
		const sameWeek = !!document.querySelector(`[data-testid="calendar-week"]:has([data-day="${today}"]) [data-day="${addDays(today, 1)}"]`)
		const heights = here.map((id, lane) => Math.max(heightOf(Number(id.slice(1))), sameWeek && next[lane] ? heightOf(Number(next[lane].slice(1))) : 0))
		const tops = laneTops(heights.map((_, lane) => ({ lane }) as Bar), (b) => heights[b.lane])
		const { keep } = fitLanes(tops, WEEK - 28 - 4, 24)
		expect(on(today)).toEqual(here.slice(0, keep).map((id, lane) => [`row ${id.slice(1)}`, `${28 + tops[lane]}px`]))
	}
	check()
	expect(read.size).toBeLessThan(80)
	expect(Math.max(...read.values())).toBe(1)

	// A row taken out of the first lanes: only the bars that could show now and couldn't before are measured.
	read.clear()
	source.removeRows(['r1'])
	flushSync()
	await tick()
	check()
	expect(read.size).toBeLessThan(4)
})

for (const titleLines of [2, 'auto'] as const)
	it(`draws each event once, the page's own heights known before any is drawn (${titleLines})`, () => {
		vi.stubGlobal('innerHeight', 1000)
		vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
			// An event taller than the guess, so fewer fit than would by it.
			return this.classList.contains('dv-cal-week') ? 160 : this.classList.contains('dv-cal-probe') || this.closest('.dv-cal-measure') ? 42 : 0
		})
		// Every event's slot made, whether or not it reached the page.
		const slots = new Set<Element>()
		const { set } = Object.getOwnPropertyDescriptor(Element.prototype, 'className')!
		vi.spyOn(Element.prototype, 'className', 'set').mockImplementation(function (this: Element, value) {
			if (/\bdv-cal-slot\b/.test(value)) slots.add(this)
			set!.call(this, value)
		})
		const today = todayKey()
		const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 200 }, (_, i) => ({ id: `r${i}`, values: { name: `row ${i}`, when: addDays(today, i % 5) } })))
		const view = $state(makeView(source.fields, { kind: 'calendar' }))
		view.calendar = { field: 'when', span: 'month', titleLines } as typeof view.calendar
		render(ViewHost, { source, view })
		flushSync()
		const shown = document.querySelectorAll('.dv-cal-week .dv-cal-slot').length
		expect(shown).toBeGreaterThan(5)
		expect([...slots].filter((el) => !el.querySelector('.dv-cal-measure-text'))).toHaveLength(shown)
	})

it('leaves out a week’s line of properties when that lets it show more of its events', async () => {
	vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
		// Room for two events with their properties (42px each), or four without (22px).
		if (this.classList.contains('dv-cal-week')) return 28 + 4 + 4 * 24
		return this.classList.contains('dv-cal-probe') ? 42 : 0
	})
	const today = todayKey()
	const fields: Field[] = [...FIELDS, { id: 'note', name: 'Note', type: 'text' }]
	const source = new MemorySource(fields, [0, 0, 0, 0, 7].map((by, i) => ({ id: `r${i}`, values: { name: `row ${i}`, when: addDays(today, by), note: 'Kept' } })))
	const view = $state(makeView(source.fields, { kind: 'calendar' }))
	view.fields = fields.map((f) => ({ id: f.id, hidden: false }))
	view.calendar = { field: 'when', span: 'month' }
	render(ViewHost, { source, view })
	flushSync()
	await tick()
	const bars = (day: string) => [...document.querySelectorAll<HTMLElement>(`[data-day="${day}"] .dv-cal-slot`)]
	expect(bars(today)).toHaveLength(4)
	expect(document.querySelector('[data-testid="calendar-more"]')).toBeNull()
	expect(bars(today)[0].querySelector('.dv-cal-props')).toBeNull()
	// The next week has room for its one, properties and all.
	expect(bars(addDays(today, 7))[0].querySelector('.dv-cal-props')).not.toBeNull()
})
