/**
 * Which group's heading is held under a view's header as its rows scroll past (flourish
 * 101), and how far the next heading has pushed it up. A layout whose groups are sections (List,
 * Gallery) gets this from CSS sticky alone; the table draws its rows and headings flat and windowed
 * (a long group's own heading isn't drawn once it's far above), so it holds a copy, placed by this.
 *
 * `drawn` is what's drawn, in order (drawnIn); `line` is where the header ends, `h` the held
 * heading's height. It runs on every scrolled frame, so it measures only the rows down to the line
 * and the headings.
 */
export function stuckGroup(drawn: readonly HTMLElement[], line: number, h: number): { key: string; shift: number } | null {
	const at = drawn.find((el) => el.getBoundingClientRect().bottom > line)
	if (!at) return null
	const key = keyOf(at)
	// Its own heading shows whole where it is: nothing to hold.
	if (isHead(at) && at.getBoundingClientRect().top >= line - 0.5) return null
	for (const el of drawn) {
		if (!isHead(el) || keyOf(el) === key) continue
		const { top } = el.getBoundingClientRect()
		if (top > line) return { key, shift: Math.min(0, top - line - h) }
	}
	return { key, shift: 0 }
}

const isHead = (el: HTMLElement) => el.dataset.groupHead !== undefined
const keyOf = (el: HTMLElement) => (isHead(el) ? el.dataset.groupHead : el.dataset.group) ?? ''

/** What's drawn in `box`, in order: headings carry `data-group-head`, rows `data-row-id` and `data-group`. */
export const drawnIn = (box: Element | null | undefined) => ([...(box?.children ?? [])] as HTMLElement[]).filter((el) => isHead(el) || (el.dataset.rowId !== undefined && el.dataset.group !== undefined))
