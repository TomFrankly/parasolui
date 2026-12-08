/**
 * Where a calendar view puts its rows, as plain data: the weeks a month or a week shows, each row as
 * an event on its days (a start date, and an end when the view has an End date property), and each
 * week's events laid in lanes, a bar spanning its days, with "+N more" where a day runs out of room.
 */
import { addDays, dayDate, dayKey, daysBetween } from '@parasolui/ui/date-picker'
import type { Value } from '../core/model'
import { dayOf } from '../core/types'
import { lineStep } from '../parts/line-step'

/**
 * A row on the calendar: the days it runs (`start` to `end`, both `YYYY-MM-DD`), its time if it
 * has one, and its end's time if the end has one.
 */
export type CalEvent = { id: string; start: string; end: string; time: Date | null; endTime?: Date | null }

/** The calendar's spans: a month, a week, three days, a day. All but a month show the hours. */
export type CalSpan = 'month' | 'week' | '3day' | 'day'

/** The rows that have a date, as events, in the order given (the view's). An end before the start is ignored. */
export function eventsOf(rows: readonly string[], value: (row: string, field: string) => Value, field: string, endField: string | null): CalEvent[] {
	const out: CalEvent[] = []
	for (const id of rows) {
		const v = value(id, field)
		const start = dayOf(v)
		if (!start) continue
		const w = endField ? value(id, endField) : null
		const e = dayOf(w) ?? ''
		const time = typeof v === 'string' && v.includes('T') ? new Date(v) : null
		const endTime = typeof w === 'string' && w.includes('T') && e >= start ? new Date(w) : null
		out.push({ id, start, end: e && e > start ? e : start, time, endTime: endTime && time && endTime > time ? endTime : null })
	}
	return out
}

/** The first day of the week `day` is in. */
export function weekStartOf(day: string, weekStart: 0 | 1): string {
	const dow = dayDate(day).getDay()
	return addDays(day, -((dow - weekStart + 7) % 7))
}

/** Saturday or Sunday. */
export const isWeekend = (day: string) => dayDate(day).getDay() % 6 === 0

/**
 * The days shown around `anchor`, in rows: its month's (whole weeks, four to six of them), its
 * week, three days from it, or the day. With `weekends` off, a month or a week leaves out
 * Saturdays and Sundays.
 */
export function weeksFor(anchor: string, span: CalSpan, weekStart: 0 | 1, weekends = true): string[][] {
	const keep = (days: string[]) => (weekends ? days : days.filter((d) => !isWeekend(d)))
	const week = (from: string) => keep(Array.from({ length: 7 }, (_, i) => addDays(from, i)))
	if (span === 'day') return [[anchor]]
	if (span === '3day') return [[anchor, addDays(anchor, 1), addDays(anchor, 2)]]
	if (span === 'week') return [week(weekStartOf(anchor, weekStart))]
	const first = `${anchor.slice(0, 7)}-01`
	const d = dayDate(first)
	const last = dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))
	const weeks: string[][] = []
	for (let from = weekStartOf(first, weekStart); from <= last; from = addDays(from, 7)) weeks.push(week(from))
	return weeks
}

/** The day `n` steps on from `anchor`: months, weeks, three days or days (a month step keeps to the 1st, so it never skips one). */
export function stepAnchor(anchor: string, span: CalSpan, n: number): string {
	if (span === 'week') return addDays(anchor, 7 * n)
	if (span === '3day') return addDays(anchor, 3 * n)
	if (span === 'day') return addDays(anchor, n)
	const d = dayDate(`${anchor.slice(0, 7)}-01`)
	return dayKey(new Date(d.getFullYear(), d.getMonth() + n, 1))
}

/** A bar in a week: its event, the column it starts in (0–6), how many days it covers there, its lane, and whether it runs on from the week before or into the next. */
export type Bar = { ev: CalEvent; col: number; span: number; lane: number; before: boolean; after: boolean }

/**
 * A week's events in lanes: each takes the lowest lane free across its days (earlier starts first,
 * then longer ones). With `lanes` rows of room, everything fits, or the last row is kept for
 * "+N more" and the events that don't fit above it are counted on each of their days (`more`), and
 * listed there (`hidden`).
 */
export function layWeek(week: readonly string[], events: readonly CalEvent[], lanes: number): { bars: Bar[]; more: number[]; hidden: CalEvent[][]; used: number } {
	const n = week.length
	const from = week[0]
	const to = week[n - 1]
	// The columns an event covers: the days shown from its start to its end (a week without its
	// weekend skips them, and an event only on a hidden day isn't shown).
	const cols = (e: CalEvent) => {
		const a = week.findIndex((d) => d >= e.start)
		let b = -1
		for (let i = n - 1; i >= 0; i--) if (week[i] <= e.end) { b = i; break }
		return a < 0 || b < a ? null : [a, b]
	}
	const inWeek = events.filter((e) => e.start <= to && e.end >= from && cols(e))
	const order = inWeek.map((e, i) => ({ e, i })).sort((a, b) => (a.e.start < b.e.start ? -1 : a.e.start > b.e.start ? 1 : daysBetween(b.e.start, b.e.end) - daysBetween(a.e.start, a.e.end) || a.i - b.i))
	const taken: boolean[][] = []
	const all: Bar[] = []
	for (const { e } of order) {
		const [col, last] = cols(e)!
		let lane = 0
		while (taken[lane]?.slice(col, last + 1).some(Boolean)) lane++
		taken[lane] ??= Array(n).fill(false)
		for (let c = col; c <= last; c++) taken[lane][c] = true
		all.push({ ev: e, col, span: last - col + 1, lane, before: e.start < week[col], after: e.end > week[last] })
	}
	const used = taken.length
	const more = Array(n).fill(0)
	const hidden: CalEvent[][] = Array.from({ length: n }, (): CalEvent[] => [])
	if (used <= lanes) return { bars: all, more, hidden, used }
	const room = Math.max(0, lanes - 1)
	const bars: Bar[] = []
	for (const b of all) {
		if (b.lane < room) bars.push(b)
		else
			for (let c = b.col; c < b.col + b.span; c++) {
				more[c]++
				hidden[c].push(b.ev)
			}
	}
	return { bars, more, hidden, used: room }
}

/** An event in a day's hours: where it starts and how long it runs (minutes from midnight), and its column among the ones it overlaps. */
export type Slot = { ev: CalEvent; top: number; length: number; col: number; cols: number }

/** Whether an event goes in the hours (a time, ending the same day) rather than the all-day strip. */
export const isTimed = (e: CalEvent) => !!e.time && !Number.isNaN(e.time.getTime()) && e.start === e.end

/** Minutes from midnight. */
export const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes()

/** How long an event with no end time runs in the hours. */
export const DEFAULT_LENGTH = 60

/**
 * A day's timed events in the hours: each from its time to its end's (an hour when it has none, a
 * quarter at least), side by side where they overlap, as calendars do: a run of overlapping events
 * shares the width, each in the first column free when it starts.
 */
export function layDay(day: string, events: readonly CalEvent[]): Slot[] {
	const list = events
		.filter((e) => isTimed(e) && e.start === day)
		.map((e) => {
			const top = minutesOf(e.time!)
			const end = e.endTime ? minutesOf(e.endTime) : top + DEFAULT_LENGTH
			return { ev: e, top, length: Math.max(15, Math.min(24 * 60, end) - top), col: 0, cols: 1 }
		})
		.sort((a, b) => a.top - b.top || b.length - a.length)
	let run: Slot[] = []
	let runEnd = -1
	const close = () => {
		const n = Math.max(1, ...run.map((s) => s.col + 1))
		for (const s of run) s.cols = n
		run = []
	}
	for (const s of list) {
		if (s.top >= runEnd) close()
		const ends: number[] = []
		for (const o of run) ends[o.col] = Math.max(ends[o.col] ?? -1, o.top + o.length)
		let col = 0
		while (ends[col] !== undefined && ends[col] > s.top) col++
		s.col = col
		run.push(s)
		runEnd = Math.max(runEnd, s.top + s.length)
	}
	close()
	return list
}

/** A day and minutes from midnight as a value, `YYYY-MM-DDTHH:mm` (minutes past the day roll on to the next). */
export function atMinutes(day: string, minutes: number): string {
	const d = addDays(day, Math.floor(minutes / 1440))
	const m = ((minutes % 1440) + 1440) % 1440
	return `${d}T${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * A date value `minutes` on: a moment moves by them (written as local `YYYY-MM-DDTHH:mm`), a day by
 * the whole days in them.
 */
export function shiftMinutes(v: string, minutes: number): string {
	if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return addDays(v, Math.round(minutes / 1440))
	const d = new Date(v)
	if (Number.isNaN(d.getTime())) return v
	d.setMinutes(d.getMinutes() + minutes)
	return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * A date value `n` days on, as it was written: a day stays a day; a moment keeps its time of day
 * (local) and is written as local `YYYY-MM-DDTHH:mm`, with seconds when it had them.
 */
export function shiftDate(v: string, n: number): string {
	if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return addDays(v, n)
	const d = new Date(v)
	if (Number.isNaN(d.getTime())) return v
	d.setDate(d.getDate() + n)
	const s = d.getSeconds()
	return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}${s ? `:${pad(s)}` : ''}`
}

/**
 * Where an arrow key goes from the event `from`. In a month, ↓ ↑ go to the nearest event a
 * week on or back (the same weekday when there is one) and ← → to the next or previous event by
 * date. In the hours (a week, three days, a day), ← → go to the next or previous day with events,
 * nearest in time, and ↓ ↑ to the next event that day, stopping at its ends. Events the calendar
 * doesn't draw (all on hidden weekends) are skipped; undefined when `from` isn't on the calendar.
 */
export function calendarArrow(events: readonly CalEvent[], from: string, key: string, span: CalSpan, weekStart: 0 | 1, weekends = true): string | undefined {
	const shown = events.filter((e) => weekends || !allWeekend(e))
	// By date, then time (all day first), then the view's order: the order the calendar draws them in.
	const order = shown.map((e, i) => ({ e, i, t: e.time && !Number.isNaN(e.time.getTime()) ? minutesOf(e.time) : -1 }))
	order.sort((a, b) => (a.e.start < b.e.start ? -1 : a.e.start > b.e.start ? 1 : a.t - b.t || a.i - b.i))
	const ids = order.map((o) => o.e.id)
	const at = ids.indexOf(from)
	if (at < 0) return undefined
	const by = key === 'ArrowDown' || key === 'ArrowRight' ? 1 : -1
	const across = key === 'ArrowLeft' || key === 'ArrowRight'
	/** The events in lines: by week in a month, by day in the hours. */
	const linesBy = (lineOf: (e: CalEvent) => string) => {
		const lines = new Map<string, string[]>()
		for (const o of order) {
			const k = lineOf(o.e)
			lines.set(k, [...(lines.get(k) ?? []), o.e.id])
		}
		return [...lines.values()]
	}
	const ev = new Map(order.map((o) => [o.e.id, o]))
	if (span === 'month') {
		if (across) return ids[Math.max(0, Math.min(ids.length - 1, at + by))]
		const week = (e: CalEvent) => weekStartOf(e.start, weekStart)
		return lineStep(linesBy(week), from, by, (id) => daysBetween(week(ev.get(id)!.e), ev.get(id)!.e.start))
	}
	const days = linesBy((e) => e.start)
	if (across) return lineStep(days, from, by, (id) => ev.get(id)!.t)
	const day = days.find((d) => d.includes(from))!
	return day[Math.max(0, Math.min(day.length - 1, day.indexOf(from) + by))]
}

/** Every day of the event is a Saturday or Sunday. */
function allWeekend(e: CalEvent) {
	for (let d = e.start; d <= e.end; d = addDays(d, 1)) if (!isWeekend(d)) return false
	return true
}
