/**
 * DataTable's rules (DataTable.svelte), kept apart so they can be tested without a DOM: sorting
 * by a column, and moving the selection with the arrow keys.
 */

export type SortDir = 'asc' | 'desc'
export type TableSort = { key: string; dir: SortDir } | null

export type TableColumn<T> = {
	key: string
	label: string
	/** A CSS grid track or width, e.g. '8rem' or '1fr'. Columns without one share the rest. */
	width?: string
	align?: 'start' | 'end'
	/** Sorts by this column when its header is clicked. Without it the header is plain text. */
	compare?: (a: T, b: T) => number
	/** The header keeps its label for screen readers but shows nothing (an icon or actions column). */
	hideLabel?: boolean
}

/** A click on a column's header: ascending, then descending, then back to the given order. */
export function nextSort(sort: TableSort, key: string): TableSort {
	if (sort?.key !== key) return { key, dir: 'asc' }
	return sort.dir === 'asc' ? { key, dir: 'desc' } : null
}

/** The rows in the sort's order (a stable sort; the given order without one). */
export function sortRows<T>(rows: readonly T[], columns: readonly TableColumn<T>[], sort: TableSort): T[] {
	const compare = sort && columns.find((c) => c.key === sort.key)?.compare
	if (!compare) return [...rows]
	const sign = sort.dir === 'asc' ? 1 : -1
	return rows
		.map((row, i) => ({ row, i }))
		.sort((a, b) => sign * compare(a.row, b.row) || a.i - b.i)
		.map((x) => x.row)
}

/**
 * The key the selection moves to for a key press on the table, or undefined when the key isn't
 * one of the table's. ↑ / ↓ move one row, Home / End to the ends; from no selection ↓ and Home
 * pick the first row, ↑ and End the last.
 */
export function moveSelection(keys: readonly string[], current: string | null, key: string): string | undefined {
	if (!keys.length) return undefined
	const at = current === null ? -1 : keys.indexOf(current)
	switch (key) {
		case 'ArrowDown':
			return keys[at < 0 ? 0 : Math.min(keys.length - 1, at + 1)]
		case 'ArrowUp':
			return keys[at < 0 ? keys.length - 1 : Math.max(0, at - 1)]
		case 'Home':
			return keys[0]
		case 'End':
			return keys[keys.length - 1]
		default:
			return undefined
	}
}

/** The grid's column tracks: each column's width, or a share of what's left. */
export function gridTracks(columns: readonly { width?: string }[]): string {
	return columns.map((c) => c.width ?? 'minmax(0, 1fr)').join(' ')
}
