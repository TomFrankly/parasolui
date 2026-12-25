/** Arrow keys on items laid out in lines, as plain data so any layout can use it. */

/**
 * The item on the line after (1) or before (-1) the one `from` is on, nearest its place along the
 * line (`place`, its index by default), skipping empty lines: the card below in a gallery (lines are
 * rows of cards), the next column on a board (lines are columns), the same weekday next week in a
 * calendar month (lines are weeks, the place a day). `from` itself on the first or last line, as
 * Finder stays put; undefined when `from` is on no line.
 */
export function lineStep<T>(lines: readonly (readonly T[])[], from: T, by: 1 | -1, place: (item: T, i: number) => number = (_, i) => i): T | undefined {
	const at = lines.findIndex((l) => l.includes(from))
	if (at < 0) return undefined
	const p = place(from, lines[at].indexOf(from))
	for (let l = at + by; l >= 0 && l < lines.length; l += by) {
		if (!lines[l].length) continue
		let best = lines[l][0]
		let gap = Infinity
		// The nearest; on a tie the earlier one.
		lines[l].forEach((x, i) => {
			const d = Math.abs(place(x, i) - p)
			if (d < gap) [best, gap] = [x, d]
		})
		return best
	}
	return from
}

/** Where an item is on a line, -1 when it isn't: a line that can say so at once isn't looked through. */
export type PlaceIn = (line: readonly string[], id: string) => number

/** `lineStep` by each item's index, for lines as long as a board's columns: only where `from` is and where it goes are read. */
export function columnStep(lines: readonly (readonly string[])[], from: string, by: 1 | -1, placeIn: PlaceIn): string | undefined {
	const [at, p] = find(lines, from, placeIn)
	if (at < 0) return undefined
	for (let l = at + by; l >= 0 && l < lines.length; l += by) if (lines[l].length) return lines[l][Math.min(p, lines[l].length - 1)]
	return from
}

/** `lineStep` where each group's items are dealt into lines of `cols` (a gallery's cards), without making the lines. */
export function gridStep(groups: readonly (readonly string[])[], cols: number, from: string, by: 1 | -1, placeIn: PlaceIn): string | undefined {
	const [at, p] = find(groups, from, placeIn)
	if (at < 0) return undefined
	const start = p - (p % cols) + by * cols
	const near = (ids: readonly string[], line: number) => ids[Math.min(line + (p % cols), ids.length - 1)]
	if (start >= 0 && start < groups[at].length) return near(groups[at], start)
	for (let g = at + by; g >= 0 && g < groups.length; g += by) {
		const n = groups[g].length
		if (n) return near(groups[g], by > 0 ? 0 : n - 1 - ((n - 1) % cols))
	}
	return from
}

/** The first line `id` is on, and where on it; -1 when it's on none. */
function find(lines: readonly (readonly string[])[], id: string, placeIn: PlaceIn): [number, number] {
	for (let l = 0; l < lines.length; l++) {
		const p = placeIn(lines[l], id)
		if (p >= 0) return [l, p]
	}
	return [-1, -1]
}
