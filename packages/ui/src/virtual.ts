/**
 * Windowing for a long list of same-height rows (desktop/ListPane.svelte; `@parasolui/ui/list`), kept apart so it
 * can be tested without a DOM. Two rules:
 *
 * - `windowOf`: which rows to render for a scroll position, with some rows of overscan each side so
 *   a fast scroll or an arrow key never shows a gap.
 * - `revealOffset`: where to scroll so a row the keyboard moved to is in view with its neighbour
 *   peeking (design rule 20, the same rules as list-fade.ts's `revealRow`, done from the row index
 *   because a windowed row past the edge isn't in the DOM yet).
 *
 * - `windowOfTops` / `revealSpan`: the same for rows of different heights (a grouped list's
 *   headers, a grid's rows of tiles; CommandPalette), from each row's top.
 *
 * Lengths are layout px (desktop windows only, never the popup's scaled card).
 */

/** Lists shorter than this render every row: windowing isn't worth it. */
export const WINDOW_FROM = 120

export type Window = { start: number; end: number }

/** The rows [start, end) to render. */
export function windowOf(scrollTop: number, viewport: number, rowHeight: number, count: number, overscan = 8): Window {
	if (count <= WINDOW_FROM) return { start: 0, end: count }
	// Not measured yet (the first draw): a first screenful, never the whole list.
	if (rowHeight <= 0) return { start: 0, end: WINDOW_FROM }
	const first = Math.floor(Math.max(0, scrollTop) / rowHeight)
	const shown = Math.ceil(Math.max(viewport, rowHeight) / rowHeight) + 1
	return { start: Math.max(0, first - overscan), end: Math.min(count, first + shown + overscan) }
}

/**
 * The scrollTop that shows row `index` clear of the edge fade with the next row past it in view,
 * or null when it already shows. The first row scrolls to the very top, the last to the very end.
 * `edge` is the scroller's padding before the first row and after the last.
 */
export function revealOffset(
	index: number,
	{
		scrollTop,
		viewport,
		rowHeight,
		count,
		fade = 32,
		edge = 0,
	}: { scrollTop: number; viewport: number; rowHeight: number; count: number; fade?: number; edge?: number },
): number | null {
	if (index < 0 || index >= count || viewport <= 0) return null
	const max = Math.max(0, count * rowHeight + 2 * edge - viewport)
	if (index === 0) return scrollTop === 0 ? null : 0
	if (index === count - 1) return scrollTop >= max ? null : max
	const inset = Math.min(fade, viewport / 4)
	const top = edge + index * rowHeight
	// The neighbours: the row before and the row after should peek (at least partly in view).
	const before = top - rowHeight
	const after = top + 2 * rowHeight
	const wantTop = Math.max(before + rowHeight / 2, top - inset)
	const wantBottom = Math.min(after - rowHeight / 2, top + rowHeight + inset)
	if (wantTop >= scrollTop && wantBottom <= scrollTop + viewport) return null
	const next = wantTop < scrollTop ? wantTop : wantBottom - viewport
	return Math.min(max, Math.max(0, Math.round(next)))
}

/** How many rows a PageUp / PageDown moves: one viewport, less one row of overlap. */
export const pageRows = (viewport: number, rowHeight: number) => Math.max(1, Math.floor(viewport / Math.max(1, rowHeight)) - 1)

/** The last row whose top is at or above `y` (rows 0..count-1, `tops` sorted, `tops[count]` the end). */
function rowAt(tops: readonly number[], y: number): number {
	let lo = 0
	let hi = tops.length - 2
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1
		if (tops[mid] <= y) lo = mid
		else hi = mid - 1
	}
	return Math.max(0, lo)
}

/**
 * `windowOf` for rows of different heights: `tops[i]` is row i's top and `tops[count]` where the
 * last one ends, so `tops` has one more entry than there are rows.
 */
export function windowOfTops(scrollTop: number, viewport: number, tops: readonly number[], overscan = 8): Window {
	const count = Math.max(0, tops.length - 1)
	if (count <= WINDOW_FROM) return { start: 0, end: count }
	const first = rowAt(tops, Math.max(0, scrollTop))
	const last = rowAt(tops, Math.max(0, scrollTop) + Math.max(1, viewport))
	return { start: Math.max(0, first - overscan), end: Math.min(count, last + 1 + overscan) }
}

/**
 * Where to scroll so a row spanning [top, bottom) shows clear of the edge fades with its
 * neighbours peeking (`before`: the previous row's top, `after`: the next row's bottom), or null
 * when it already does: list-fade.ts's `revealRow` worked out from numbers, for a row that may not
 * be drawn yet. The first and last rows (to the very start and end) are the caller's.
 */
export function revealSpan({
	top,
	bottom,
	before = top,
	after = bottom,
	scrollTop,
	viewport,
	fade = 32,
}: {
	top: number
	bottom: number
	before?: number
	after?: number
	scrollTop: number
	viewport: number
	fade?: number
}): number | null {
	if (viewport <= 0) return null
	const inset = Math.min(fade, viewport / 4)
	let start = top - inset
	let end = bottom + inset
	const shows = (from: number, to: number) => from >= scrollTop && to <= scrollTop + viewport
	if (shows(start, end)) {
		const both = after - before <= viewport
		if (both ? shows(before, after) : shows(before, end) || shows(start, after)) return null
	}
	// The neighbour in the direction of travel first, and only one that fits with the row.
	const forward = (start + end) / 2 > scrollTop + viewport / 2
	for (const side of forward ? ['after', 'before'] : ['before', 'after']) {
		if (side === 'after') {
			if (after - start <= viewport) end = Math.max(end, after)
		} else if (end - before <= viewport) {
			start = Math.min(start, before)
		}
	}
	if (end > scrollTop + viewport) return Math.max(0, Math.round(end - viewport))
	if (start < scrollTop) return Math.max(0, Math.round(start))
	return null
}
