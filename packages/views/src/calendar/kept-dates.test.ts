// What a calendar keeps of its rows' dates from one change to the next reads as it would read afresh.
import { describe, expect, it } from 'vitest'
import { grown } from '../core/columns'
import type { DataSource, Value } from '../core/model'
import { columnReader } from '../parts/column-reader'
import { KeptDates, KeptEvents } from './kept-dates'
import { atRow, DateReads, eventsIn, rowDates } from './place'

const DAYS = ['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-29T01:30:00Z', '2026-03-08T10:00:00Z', '2026-03-10', '2026-03-31T23:30:00-08:00', '2026-04-02', '2026-04-20', '1999-01-01', '2026-02-30', 'soon', '', null, 7, true] as Value[]

/** A source over plain columns: a write copies the column it changes, as the kit's own does, or changes it in place, as an app's may. */
function table(ids: string[], rnd: (n: number) => number) {
	const day = () => DAYS[rnd(DAYS.length)]
	const now = { rows: ids as readonly string[], on: ids.map(day), to: ids.map(day), lost: new Map<string, Value>() }
	let cells = 0
	const source = {
		get rows() {
			return now.rows
		},
		column: (f: string) => (f === 'on' ? now.on : now.to),
		cell: (row: string, f: string) => (cells++, { value: now.rows.includes(row) ? (f === 'on' ? now.on : now.to)[now.rows.indexOf(row)] : (now.lost.get(row + f) ?? null) }),
	} as unknown as DataSource
	return { now, source, day, cells: () => cells }
}

describe('a calendar’s dates kept between changes', () => {
	it('reads as they would afresh, after any changes to the rows, the view and the days shown', () => {
		let seed = 21
		const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
		let sameLists = 0
		for (let run = 0; run < 250; run++) {
			const { now, source, day } = table(Array.from({ length: rnd(40) }, (_, i) => `r${i}`), rnd)
			let next = 100
			let shown = [...now.rows]
			let span: [string, string] | null = ['2026-03-01', '2026-04-04']
			let end: string | null = rnd(2) ? 'to' : null
			const kept = new KeptDates()
			const [some, all] = [new KeptEvents(new DateReads()), new KeptEvents(new DateReads())]
			let before: unknown
			for (let step = 0; step < 14; step++) {
				const at = rnd(now.rows.length + 1)
				const what = rnd(12)
				if (what < 3 && now.rows.length) {
					// Dates written, in one field.
					const f = rnd(2) ? 'on' : 'to'
					if (rnd(3)) now[f] = [...now[f]]
					for (let k = rnd(4); k--; ) now[f][rnd(now.rows.length)] = day()
				} else if (what === 3 || what === 4) {
					// A row added: at the end as the source's rows grow, or anywhere.
					const id = `n${next++}`
					const last = what === 3
					const put = last ? now.rows.length : at
					const into = <T,>(list: readonly T[], x: T) => [...list.slice(0, put), x, ...list.slice(put)]
					now.rows = last ? grown(now.rows, into(now.rows, id)) : into(now.rows, id)
					;[now.on, now.to] = [into(now.on, day()), into(now.to, day())]
					if (rnd(6)) shown = rnd(2) ? [...shown, id] : [id, ...shown]
				} else if (what === 5) {
					// Rows taken out, and perhaps still listed until the view reads them again.
					const gone = new Set(now.rows.slice(at, at + rnd(3)))
					const keep = now.rows.map((r) => !gone.has(r))
					for (const r of gone) now.lost.set(`${r}on`, day())
					;[now.on, now.to, now.rows] = [now.on.filter((_, i) => keep[i]), now.to.filter((_, i) => keep[i]), now.rows.filter((_, i) => keep[i])]
					if (rnd(4)) shown = shown.filter((r) => !gone.has(r))
				} else if (what === 6 && shown.length) shown = [...shown.slice(at), ...shown.slice(0, at)]
				else if (what === 7) shown = now.rows.filter(() => rnd(5))
				else if (what === 8) shown = [...shown].reverse()
				else if (what === 9) span = rnd(4) ? [`2026-0${1 + rnd(4)}-01`, `2026-0${5 + rnd(3)}-01`] : null
				else if (what === 10) end = end ? null : 'to'
				const fresh = rowDates(shown, columnReader(source), 'on', end)
				const dates = kept.read(shown, source, 'on', end)
				expect({ ...dates }, `run ${run} step ${step}`).toEqual(fresh)
				const events = some.read(dates, span)
				expect(events, `run ${run} step ${step}`).toEqual(eventsIn(shown, atRow(fresh), 'on', end, span, new DateReads()))
				expect(all.read(dates, null), `run ${run} step ${step}, every day`).toEqual(eventsIn(shown, atRow(fresh), 'on', end, null, new DateReads()))
				if (events === before) sameLists++
				before = events
			}
		}
		expect(sameLists).toBeGreaterThan(100)
	})

	it('reads rows kept as deep state, or that repeat an id, a cell at a time', () => {
		const { now, source, cells } = table(['a', 'b', 'c'], (n) => 1 % n)
		const kept = new KeptDates()
		kept.read(['c', 'a'], source, 'on', 'to')
		expect(cells()).toBe(0)
		now.rows = ['a', 'b', 'a']
		now.on = ['2026-03-01', '2026-03-02', '2026-03-03']
		expect(kept.read(['a', 'b', 'a'], source, 'on', null).start).toEqual(['2026-03-01', '2026-03-02', '2026-03-01'])
		expect(cells()).toBe(3)
		// The same place written in place: read again, not taken as unchanged.
		Object.assign(source, { raw: false })
		now.rows = ['a', 'b', 'c']
		expect(kept.read(now.rows, source, 'on', null).start[1]).toBe('2026-03-02')
		now.on[1] = '2026-05-05'
		expect(kept.read(now.rows, source, 'on', null).start[1]).toBe('2026-05-05')
	})

	it('goes over only the rows between the first and last that changed', () => {
		const rows = Array.from({ length: 1000 }, (_, i) => `r${i}`)
		const now = { on: rows.map((): Value => '2026-03-05') }
		const source = { rows, column: () => now.on, cell: () => ({ value: null as Value }) } as unknown as DataSource
		const [kept, reads] = [new KeptDates(), new DateReads()]
		const events = new KeptEvents(reads)
		const first = events.read(kept.read(rows, source, 'on', null), null)
		let asked = 0
		reads.read = ((read) => (v: Value) => (asked++, read.call(reads, v)))(reads.read)
		expect(events.read(kept.read(rows, source, 'on', null), null)).toBe(first)
		now.on = now.on.with(500, '2026-03-06')
		const after = events.read(kept.read(rows, source, 'on', null), null)
		// Its start and its missing end.
		expect(asked).toBe(2)
		expect(after[500].start).toBe('2026-03-06')
		expect(after.every((e, i) => i === 500 || e === first[i])).toBe(true)
	})
})
