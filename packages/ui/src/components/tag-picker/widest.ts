// A long option list draws only the rows near its scroll position, so a picker as wide as its
// widest row (in a popover sized by its content) would change width as rows come and go. These are
// the rows that decide the width, found without drawing the rest: the list keeps them in place
// with no height.
import type { TagOption } from './tag-picker.svelte'

/** What a text's width is read with: a canvas set to the font it's drawn in (tests pass their own). */
export type Measure = (text: string) => number

/** Each text's width as the sum of its characters', kept while the font stays: what's measured whole is only what could be the widest. */
export class Widths {
	#chars = new Map<number, number>()
	#sums = new Map<string, number>()
	constructor(readonly measure: Measure) {}
	/** At least the text's width in a font whose kerning only tightens. */
	sum(text: string): number {
		let w = this.#sums.get(text)
		if (w !== undefined) return w
		w = 0
		for (let i = 0; i < text.length; i++) {
			const c = text.codePointAt(i)!
			if (c > 0xffff) i++
			let one = this.#chars.get(c)
			if (one === undefined) this.#chars.set(c, (one = this.measure(String.fromCodePoint(c))))
			w += one
		}
		this.#sums.set(text, w)
		return w
	}
}

/**
 * The widest row of each kind: plain, with a tick, with a note, with both (each kind adds its own
 * fixed parts, so one of these is the widest of all). In list order; none for an empty list.
 */
export function widestRows(rows: readonly TagOption[], picked: ReadonlySet<string>, label: Widths, note: Widths): TagOption[] {
	const sums = new Float64Array(rows.length)
	const kindOf = new Uint8Array(rows.length)
	const top = [-1, -1, -1, -1]
	for (let i = 0; i < rows.length; i++) {
		const o = rows[i]
		const k = (kindOf[i] = (o.note ? 1 : 0) + (picked.has(o.id) ? 2 : 0))
		sums[i] = label.sum(o.label) + (o.note ? note.sum(o.note) : 0)
		if (top[k] < 0 || sums[i] > sums[top[k]]) top[k] = i
	}
	const width = (o: TagOption) => label.measure(o.label) + (o.note ? note.measure(o.note) : 0)
	const best = top.map((i) => (i < 0 ? 0 : width(rows[i])))
	// Only a row whose characters add up to more than the best so far can be wider than it.
	for (let i = 0; i < rows.length; i++) {
		const k = kindOf[i]
		if (i === top[k] || sums[i] <= best[k]) continue
		const w = width(rows[i])
		if (w > best[k]) (best[k] = w), (top[k] = i)
	}
	return top.filter((i) => i >= 0).sort((a, b) => a - b).map((i) => rows[i])
}

/** The widths of text drawn as `el` draws its own, or null where there's no canvas (a test's DOM). */
export function widthsOf(el: Element): Widths | null {
	const ctx = document.createElement('canvas').getContext?.('2d')
	if (!ctx) return null
	const s = getComputedStyle(el)
	ctx.font = s.font
	const space = parseFloat(s.letterSpacing) || 0
	return new Widths((text) => ctx.measureText(text).width + space * text.length)
}
