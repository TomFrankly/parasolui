// Title lines on Auto: a month draws the lanes that fit with every bar as tall as its title makes it,
// measuring only the bars that could show, each once.
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { addDays, todayKey } from '@parasolui/ui/date-picker'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'
import { fitLanes, laneTops, type Bar } from './place'

beforeAll(loadAll)
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
})

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'when', name: 'When', type: 'date' },
]
const WEEK = 600
const heightOf = (row: number) => 20 + ((row * 13) % 60)

it('fits a full day’s lanes by the heights of the bars that could show, each measured once', async () => {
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
