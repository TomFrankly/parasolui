/**
 * A copy of an element to stand in for it while something moves, with only what its scroller shows:
 * each part further off is an empty box of its own height. A sidebar of thousands of rows is copied
 * as a screenful.
 */

/** How far past the scroller's edges a part is still copied whole (px): room for what a row draws outside its box. */
const PAST = 100

export type VisibleCopy = {
	copy: HTMLElement
	/** Scrolls the copy as `el` was scrolled, once it's on the page. `scale`: screen px to one of the page's own there. */
	place(scale?: number): void
}

/** Copies `el`, whose long content is in `scroller` (inside it). Reads layout, writes nothing on the page. */
export function visibleCopy(el: HTMLElement, scroller: HTMLElement | null): VisibleCopy {
	if (!scroller) return { copy: el.cloneNode(true) as HTMLElement, place() {} }
	const view = scroller.getBoundingClientRect()
	const top = view.top - PAST
	const bottom = view.bottom + PAST
	const from = scroller.scrollTop
	/** The first part in view that's copied whole, where it was, and its copy: the boxes before it may come out a little off. */
	let mark: { copy: Element; top: number } | undefined
	let body!: HTMLElement
	const inside = (node: Element, scrolls = false): Element => {
		const copy = node.cloneNode(false) as Element
		if (node === scroller) body = copy as HTMLElement
		for (const child of node.childNodes) copy.append(child instanceof HTMLElement ? part(child, scrolls) : child.cloneNode(true))
		return copy
	}
	const part = (child: HTMLElement, scrolls: boolean): Element => {
		if (child.contains(scroller)) return inside(child, child === scroller)
		if (!scrolls || !child.firstChild) return child.cloneNode(true) as Element
		const box = child.getBoundingClientRect()
		if (box.height && (box.bottom < top || box.top > bottom)) {
			const height = parseFloat(getComputedStyle(child).height)
			if (height >= 0) {
				const empty = child.cloneNode(false) as HTMLElement
				// Heights are kept in 64ths of a px, rounded down, and read back with four decimals: without the
				// sliver a box can lose a 64th, and hundreds of them a pixel.
				empty.style.height = `${height + 0.004}px`
				// With nothing in it, a column of flex items would squeeze it.
				empty.style.flex = 'none'
				return empty
			}
		}
		// Longer than what shows: its own parts, each on its own.
		if (box.height > bottom - top) return inside(child, true)
		const copy = child.cloneNode(true) as Element
		if (box.height && !mark && box.top >= view.top) mark = { copy, top: box.top }
		return copy
	}
	return {
		copy: inside(el) as HTMLElement,
		place(scale = 1) {
			body.scrollTop = from
			if (!mark) return
			const off = mark.copy.getBoundingClientRect().top - mark.top
			if (Math.abs(off) >= 0.5) body.scrollTop = from + off / scale
		},
	}
}
