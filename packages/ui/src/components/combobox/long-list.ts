// A long Combobox draws the options near its scroll position and the highlighted one, with gaps for
// the rest: which those are, and which labels make the list as wide as if every option was there.

/** Past this many rows the list draws a part of them. */
export const LONG = 150
/** How far past the view to draw, px, so a quick scroll doesn't show the gaps. */
export const OVERSCAN = 600

/** The heights (px) from the list's top that are drawn. */
export type Near = { from: number; to: number }
export const ALL: Near = { from: 0, to: Infinity }

/**
 * What a section draws: the places of its options (0 is its first), each run of the ones left out as
 * -1, -2… in order, their height in `gaps[0]`, `gaps[1]`…. The first option is `top` px down the list,
 * each is `rowH` tall, and `pinned` is one drawn wherever it is (-1 for none).
 */
export function partsOf(count: number, top: number, rowH: number, near: Near, pinned: number): { parts: number[]; gaps: number[] } {
	const parts: number[] = []
	const gaps: number[] = []
	const clamp = (n: number) => Math.max(0, Math.min(count, n))
	const start = clamp(Math.floor((near.from - top) / rowH))
	const end = Math.max(start, clamp(Math.ceil((near.to - top) / rowH)))
	let at = 0
	const draw = (from: number, to: number) => {
		if (from >= to) return
		if (from > at) parts.push(-gaps.push((from - at) * rowH))
		for (let i = from; i < to; i++) parts.push(i)
		at = to
	}
	if (pinned >= 0 && pinned < start) draw(pinned, pinned + 1)
	draw(start, end)
	if (pinned >= end) draw(pinned, pinned + 1)
	if (at < count) parts.push(-gaps.push((count - at) * rowH))
	return { parts, gaps }
}

/** Three stretches of a section can be left out at most: around the pinned option and the ones in view. */
export const GAP_KEYS = [{}, {}, {}]

/** A text's width, px. */
export type Measure = (text: string) => number

/** How many labels stay in the list to hold its width: the page's own layout says which of them is widest. */
const HOLD = 4
/** Kerning can add a little to what a label's characters measure one by one. */
const KERNING = 1.03

/** Adds a label (its place among the labels) to `best`, widest first and no more than HOLD of them. */
function keep(best: { at: number; width: number }[], at: number, width: number) {
	let to = best.length
	while (to && best[to - 1].width < width) to--
	best.splice(to, 0, { at, width })
	if (best.length > HOLD) best.pop()
}
const least = (best: { width: number }[]) => (best.length < HOLD ? -1 : best[HOLD - 1].width)

/**
 * The places of the widest of `labels`, widest first. Each is worked out from its characters' widths
 * (kept in `chars`), and only the ones that could be widest are measured whole.
 */
export function widestLabels(texts: readonly string[], measure: Measure, chars = new Map<string, number>()): number[] {
	// As a page draws them: any run of white space is one space.
	const labels = texts.map((t) => (/^ | $| {2}|[\t\n\f\r]/.test(t) ? t.replace(/[ \t\n\f\r]+/g, ' ').trim() : t))
	const most = new Float64Array(labels.length)
	const likely: { at: number; width: number }[] = []
	for (let i = 0; i < labels.length; i++) {
		let w = 0
		for (const c of labels[i]) {
			let one = chars.get(c)
			if (one === undefined) chars.set(c, (one = measure(c)))
			w += one
		}
		most[i] = w * KERNING
		if (most[i] > least(likely)) keep(likely, i, most[i])
	}
	const best: { at: number; width: number }[] = []
	for (const { at } of likely) keep(best, at, measure(labels[at]))
	const done = new Set(likely.map((l) => l.at))
	for (let i = 0; i < labels.length; i++) if (most[i] > least(best) && !done.has(i)) keep(best, i, measure(labels[i]))
	return best.map((b) => b.at)
}

/** Measures text as `el` draws its own; null where there's no canvas (a test's DOM). */
export function measureAs(el: Element): Measure | null {
	const canvas = document.createElement('canvas').getContext?.('2d')
	if (!canvas) return null
	const style = getComputedStyle(el)
	canvas.font = style.font || `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
	const spacing = parseFloat(style.letterSpacing) || 0
	return (text) => canvas.measureText(text).width + spacing * text.length
}
