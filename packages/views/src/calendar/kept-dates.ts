/**
 * What a calendar reads of its rows, kept from one change to the next. A change (a date written, a
 * row added) is read against what was read before: each row's place in the source is found once, and
 * only the rows from the first that reads otherwise to the last are gone over as events again.
 */
import { positionsOf } from '../core/columns'
import type { DataSource, Value } from '../core/model'
import { columnReader } from '../parts/column-reader'
import { atRow, eventsIn, rowDates, type CalEvent, type DateReads, type RowDates } from './place'

/** The rows' dates (`rowDates`), a row's place in the source's columns found once. The same object while none of it changed. */
export class KeptDates {
	#rows: readonly string[] = []
	#from: readonly string[] = []
	/** Each of `#rows`' places in `#from`, -1 for one that isn't there. */
	#places = new Int32Array(0)
	#last: RowDates | null = null

	read(rows: readonly string[], source: DataSource, field: string, endField: string | null): RowDates {
		const from = source.rows
		// As columnReader: rows kept as deep state, or that repeat an id, are read a cell at a time.
		if (!source.column || (source as { raw?: boolean }).raw === false || positionsOf(from).size !== from.length) return rowDates(rows, columnReader(source), field, endField)
		this.#find(rows, from)
		const cols = [source.column(field), endField ? source.column(endField) : null] as const
		const was = this.#last
		const n = rows.length
		// By the values, never by the columns being the ones from before: a source may have changed one in place.
		let same = !!was && was.rows === rows && was.field === field && was.endField === endField
		const at = this.#places
		const start = new Array<Value>(n)
		const [col, endCol] = cols
		for (let i = 0; i < n; i++) {
			const v = (start[i] = at[i] < 0 ? source.cell(rows[i], field).value : col[at[i]])
			if (same && v !== was!.start[i]) same = false
		}
		let end: Value[] | null = null
		if (endField) {
			end = new Array<Value>(n)
			for (let i = 0; i < n; i++) {
				const v = (end[i] = typeof start[i] !== 'string' ? null : at[i] < 0 ? source.cell(rows[i], endField).value : endCol![at[i]])
				if (same && v !== was!.end![i]) same = false
			}
		}
		return same ? was! : (this.#last = { rows, field, endField, start, end })
	}

	/** Finds each row's place, from the row's before it in the last list: a lookup by id only where that's another row now. */
	#find(rows: readonly string[], from: readonly string[]) {
		if (rows === this.#rows && from === this.#from) return
		const [was, before] = [this.#rows, this.#places]
		const n = rows.length
		const places = new Int32Array(n)
		const byId = positionsOf(from)
		// `j`: the row's place in the last list; `by`: how far the source's rows have moved since.
		let [j, by] = [0, 0]
		for (let i = 0; i < n; i++) {
			if (rows[i] !== was[j] && rows[i] === was[j + 1]) j++
			let p = -1
			if (rows[i] === was[j]) {
				if (before[j] >= 0 && from[before[j] + by] === rows[i]) p = before[j] + by
				else if ((p = byId.get(rows[i]) ?? -1) >= 0 && before[j] >= 0) by = p - before[j]
				j++
			} else p = byId.get(rows[i]) ?? -1
			places[i] = p
		}
		;[this.#rows, this.#from, this.#places] = [rows, from, places]
	}
}

/** The events on a span of days (`eventsIn`; null: on any), only those of the rows that changed made again. The same list while none did. */
export class KeptEvents {
	#dates: DateReads
	#last: { of: RowDates; span: readonly [string, string] | null; events: CalEvent[]; places: number[] } | null = null

	constructor(dates: DateReads) {
		this.#dates = dates
	}

	read(of: RowDates, span: readonly [string, string] | null): CalEvent[] {
		const was = this.#last
		const n = of.rows.length
		const same = was && (span ? was.span?.[0] === span[0] && was.span[1] === span[1] : !was.span)
		if (same && was.of === of) return was.events
		// How many rows read as they did before the first that doesn't, and after the last.
		let [a, b] = [0, 0]
		const m = same ? was.of.rows.length : 0
		if (same) {
			const o = was.of
			const alike = (i: number, j: number) => o.rows[i] === of.rows[j] && o.start[i] === of.start[j] && (o.end?.[i] ?? null) === (of.end?.[j] ?? null)
			const most = Math.min(n, m)
			while (a < most && alike(a, a)) a++
			while (b < most - a && alike(m - 1 - b, n - 1 - b)) b++
			if (a === n && n === m) return (this.#last = { ...was, of }).events
		}
		const places: number[] = []
		const events: CalEvent[] = []
		let k = 0
		if (same) for (; k < was.places.length && was.places[k] < a; k++) places.push(was.places[k]), events.push(was.events[k])
		for (const e of eventsIn(of.rows, atRow(of), of.field, of.endField, span, this.#dates, { from: a, to: n - b, places })) events.push(e)
		if (same) {
			while (k < was.places.length && was.places[k] < m - b) k++
			for (; k < was.places.length; k++) places.push(was.places[k] + n - m), events.push(was.events[k])
		}
		this.#last = { of, span, events, places }
		return events
	}
}
