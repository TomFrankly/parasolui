/**
 * A Visit date for a collection whose rows carry no day (the artworks have a year at most), so its
 * calendar has something to show (Collection's `visits`). It's a plan for seeing the rows, not a fact about them, and
 * it's counted from the day the page opens: last month, this one and the next three always have
 * rows, however long ago the data was made.
 */
import type { MemoryRow } from '@parasolui/views'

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

/** Gives the first PLANNED rows a Visit (`visit`), about one every day and a half from a month ago on. */
export function planVisits(rows: MemoryRow[], today = new Date()): void {
	rows.slice(0, PLANNED).forEach((r, i) => (r.values.visit = dayFrom(today, FROM + Math.floor(i * EVERY))))
}
