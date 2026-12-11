/**
 * A Visit date for collections whose rows carry no day (the bench's artworks have a year at most),
 * so the calendar has something to show. It's a plan for seeing the rows, not a fact about them, and
 * it's counted from the day the page opens: last month, this one and the next three always have
 * rows, however long ago the data was made.
 */
import type { Field } from '@parasolui/views/core'
import type { MemoryRow } from '@parasolui/views'

export const VISIT: Field = { id: 'visit', name: 'Visit', type: 'date' }

/** The first rows that get a Visit. */
export const PLANNED = 100
/** The first Visit, in days from today (into last month), and the days between visits. */
const FROM = -30
const EVERY = 1.5

/** `today` moved by `n` days, as a date value (YYYY-MM-DD, local time). */
export function dayFrom(today: Date, n: number): string {
	const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + n)
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The rows with the first PLANNED given a Visit, about one every day and a half from a month ago on. */
export function withVisits(rows: MemoryRow[], today = new Date()): MemoryRow[] {
	return rows.map((r, i) => (i < PLANNED ? { ...r, values: { ...r.values, visit: dayFrom(today, FROM + Math.floor(i * EVERY)) } } : r))
}
