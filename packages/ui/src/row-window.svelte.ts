/**
 * Draws only the rows near the screen (design rule 86). A layout lists its items in order
 * (rows, and group headers between them), each with a key; the window says which of them to draw
 * and how tall the gaps above and below are, from each item's measured height (an estimate until
 * it has been drawn once). Under `threshold` items every item draws, so a short view is plain DOM
 * (find-in-page, no spacers), except while `windowed` gives true: a list still filling in parts
 * draws only what's near the screen whatever its count, as each part would otherwise draw (and
 * repaint) every item.
 *
 *   const win = new RowWindow(() => items, (it) => (it.kind === 'row' ? rowH : 40))
 *   <div {@attach win.scroller}> … <div {@attach win.body}>
 *     <div style:height="{win.range.top}px"></div>
 *     {#each win.visible as it (it.key)}<div {@attach win.measure(it.key)}>…</div>{/each}
 *     <div style:height="{win.range.bottom}px"></div>
 *
 * `span(a, b)` gives the same for a part of the list (one group's rows in a sectioned layout).
 * `range` stretches to take in the pinned items; when a pin can be far from the screen (the
 * selected line of a long list), draw `parts` instead: the rows near the screen and each pinned row
 * where it belongs, with gaps between them, so the rows between are never drawn:
 *
 *   {#each win.parts as p (p.key)}
 *     {#if 'item' in p}<div {@attach win.measure(p.key)}>…</div>{:else}<div style:height="{p.gap}px"></div>{/if}
 *   {/each}
 * Or draw `drawn` between the two gaps of `range`: the same rows, with only the gaps between them in it.
 *
 * `reveal(key)` scrolls an item that isn't drawn into view, so keyboard moves never lose it.
 *
 * **Positional mode** (`positional`), for a list far longer than anything holds (a paged source's
 * 387,803 rows): the window is given a count, the item at a position (made only for the ones
 * drawn), where a key sits (-1 when unknown), one estimated height and the few items of another
 * (`odd`: a grouped list's headings). Offsets are arithmetic, count × the height plus the
 * difference of each odd or measured item that isn't that height, so nothing costs the whole list:
 * no Map of every key, no offsets array. `items` and `index` are then empty;
 * `count` and `at(i)` work in both modes.
 *
 * A browser caps an element's height (about 33.5 million px in Chrome, 17.9 million in Firefox).
 * A positional list taller than `MAX_SCROLL` px is drawn `MAX_SCROLL` tall and its scroll position
 * scaled: scrolled to y, the window shows the items at y × (height − view) / (MAX_SCROLL − view),
 * so the thumb's place is the list's (a thumb dragged to the middle shows the middle rows) and a
 * wheel moves that many times as far (`scale`, 1 below the cap).
 *
 * **Anchoring** (`anchor`), for a layout that draws `range` or `parts`, or `span` with everything
 * after `body` moved down by `shift` px (a margin on an empty element there): when heights it hadn't
 * measured come in, the window keeps a row that was already on the screen where it was, by moving
 * the gap above the drawn items, never the scroll position, and turns the browser's scroll
 * anchoring off on the scroller. The browser's own anchoring can hold a gap still, and holding a
 * gap still while rows are drawn above it moves the scroll position, which brings in more rows,
 * frame after frame. While rows are held, the items above them count as tall as they did when the
 * hold began. The difference left between the items' offsets and where they sit shrinks to nothing
 * over the scroll back to the top (a scroll up moves the rows that much more or less than the
 * scroll), so the first item reaches the top just as the scroll position does. It's dropped where
 * nothing on the screen stays (a scroll past every drawn item, the top, a list that moves the held
 * row) and when `fixed` changes. That change is the user's own (a column's wrapping turned on or
 * off), so there the window keeps the item at the top of the screen by setting the scroll position.
 *
 * **Fixed heights** (`fixed`), while every item is known to be exactly its estimate (a table with no
 * wrapped column): an item's offset is the sum of the estimates before it (index × the height in a
 * positional list), nothing is measured, so no gap ever changes under a drawn item, and the browser's
 * scroll anchoring is off on the scroller, as there is nothing above the screen for it to hold.
 */
import { tick, untrack } from 'svelte'
import { listed, mostly, RowOffsets, type Estimates } from './row-offsets'

export type Span = { start: number; end: number; top: number; bottom: number }

/** A list said by place (RowWindow's `positional` and `whole`): read in a derived, so it can change as data comes. */
export type Positional<T> = {
	/** How many items there are. */
	count: number
	/** The item at position i (0 ≤ i < count), made when asked. The same object for the same item keeps a drawn row. */
	at(i: number): T
	/** Where an item is by its key, -1 when unknown (not held): pins and `reveal` resolve keys through it. */
	indexOf(key: string): number
	/** The height an item counts as until it's drawn. */
	estimate: number
	/**
	 * The few items known to be another height (a grouped list's headings), as [index, height] in
	 * index order: they count as that tall until drawn, and with fixed heights always.
	 */
	odd?: readonly (readonly [index: number, height: number])[]
}

/** The tallest a positional list is drawn, px: past it, the scroll position is scaled (Firefox caps an element at about 17.9 million px). */
export const MAX_SCROLL = 15_000_000
/** Measured heights a positional window keeps (the latest), so they never grow with the list. */
const KEEP_HEIGHTS = 5000

/** How a window lays out: item i's offset, the item at an offset, the whole height. */
type Geo = { n: number; total: number; off(i: number): number; find(y: number): number }
/** One thing `parts` draws: an item, or a gap as tall as the items it stands for. */
export type Part<T> = { key: string; item: T } | { key: string; gap: number }

/**
 * A positional layout: item i at `base(i)` plus the differences of the marked items before it (their
 * indexes in `at`, in order, and what the first k add up to in `pre[k]`), so it costs the marks, never the count.
 */
function marked(n: number, base: (i: number) => number, count: number, at: ArrayLike<number>, pre: ArrayLike<number>): Geo {
	/** How many marks sit before index i. */
	const before = (i: number) => {
		let lo = 0
		let hi = count
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (at[mid] < i) lo = mid + 1
			else hi = mid
		}
		return lo
	}
	const off = (i: number) => base(i) + pre[before(i)]
	return {
		n,
		total: off(n),
		off,
		// The first index whose offset is past y (as `upper` over an offsets array).
		find: (y: number) => {
			let lo = 0
			let hi = n + 1
			while (lo < hi) {
				const mid = Math.floor((lo + hi) / 2)
				if (off(mid) <= y) lo = mid + 1
				else hi = mid
			}
			return lo
		},
	}
}

/** A layout of fixed heights: every item `h` tall but the `odd` ones. */
function even(n: number, h: number, odd: readonly (readonly [index: number, height: number])[]): Geo {
	// The first index whose offset is past y.
	if (!odd.length) return { n, total: n * h, off: (i) => i * h, find: (y) => Math.min(n + 1, Math.max(0, Math.floor(y / h) + 1)) }
	const other = odd.filter(([i, m]) => i < n && m !== h)
	const pre = [0]
	for (const [, m] of other) pre.push(pre[pre.length - 1] + (m - h))
	return marked(n, (i) => i * h, other.length, other.map(([i]) => i), pre)
}

/** What a window draws: the items near the screen [start, end), the pinned ones outside them, by place, how much of the shift the gap after the first pin takes, and the whole of it. */
type Draws = { start: number; end: number; pins: readonly number[]; lead: number; range: Span }
const NO_PINS: readonly number[] = []

/** How tall drawn items have come out, on average and over how many, by their estimate. */
type Averages = ReadonlyMap<number, { avg: number; count: number }>

export class RowWindow<T extends { key: string }> {
	/** Above this many items, only those near the screen draw. */
	threshold = 150
	/** How far past the screen to draw, in px, so a quick scroll doesn't show the gaps. */
	overscan = 600
	#items: () => T[] = () => []
	#estimate: (item: T) => number = () => 0
	#pins: () => (string | null | undefined)[] = () => []
	#wholeNow: () => Positional<T> | null = () => null
	#positional: (() => Positional<T> | null) | null = null
	#anchor: () => boolean = () => false
	#fixed: () => boolean = () => false
	#windowed: () => boolean = () => false
	#overscanNow: () => number | null = () => null

	scrollTop = $state(0)
	viewH = $state(0)
	/** The scroller's scrollHeight and clientHeight, as of the last scroll or resize (not reactive). */
	scrollHeight = 0
	clientHeight = 0
	/** Where the first item starts in the scroller's content (the header and padding above it). */
	origin = $state(0)
	#heights = new Map<string, number>()
	#version = $state(0)
	#scroller: HTMLElement | null = null
	#bodyEl: HTMLElement | null = null
	/**
	 * Anchored: the row held in place (`key`, at `index`) and how far below their offsets the items
	 * sit (`by`, px) from scroll position `at` down, so heights measured after an item was drawn
	 * don't move it. The items above the held one that aren't measured count as tall as they did
	 * when the hold began (`avg`, by estimate), so averages taken again as rows come in move only
	 * what's below, never the scroll room above the held row.
	 */
	#held = $state.raw<{ by: number; at: number; key: string; index: number; avg: Map<number, number> } | null>(null)
	/** The hold while its row is where it was in the list: a list worked out again the same keeps it, one changed above it doesn't. */
	#hold = $derived.by(() => {
		const h = this.#held
		return h && this.on && !this.fixed && this.keyIndex(h.key) === h.index ? h : null
	})
	/** Items measured for the first time since the last frame: where they were drawn was a guess. */
	#fresh = new Set<string>()

	constructor(
		items: () => T[],
		estimate: (item: T) => number,
		opts: { threshold?: number; overscan?: number; pins?: () => (string | null | undefined)[]; /** The whole list by place, while it gives one: `items` and `estimate` are then not read, and the window is the one they'd make, without a pass over every item each time the list changes. */ whole?: () => Positional<T> | null; /** Positional mode while it gives a list (see above); `items` is then not read. */ positional?: () => Positional<T> | null; /** Keeps the drawn items in place itself (see above), or while it gives true. */ anchor?: boolean | (() => boolean); /** Fixed heights while it gives true (see above). */ fixed?: () => boolean; /** Only the items near the screen, whatever their count, while it gives true (see above). */ windowed?: () => boolean; /** How far past the screen to draw for now (px), in place of `overscan` while it gives a number: less while each change redraws every row drawn, more a frame at a time after. */ overscanNow?: () => number | null } = {},
	) {
		this.#items = items
		this.#estimate = estimate
		this.threshold = opts.threshold ?? 150
		this.overscan = opts.overscan ?? 600
		this.#pins = opts.pins ?? (() => [])
		this.#wholeNow = opts.whole ?? (() => null)
		this.#positional = opts.positional ?? null
		const anchor = opts.anchor ?? false
		this.#anchor = typeof anchor === 'function' ? anchor : () => anchor
		this.#fixed = opts.fixed ?? (() => false)
		this.#windowed = opts.windowed ?? (() => false)
		this.#overscanNow = opts.overscanNow ?? (() => null)
	}

	/** Whether every item is exactly its estimate, so nothing is measured (see above). */
	fixed = $derived.by(() => this.#fixed())

	/** The positional list, when in positional mode. */
	#pos = $derived.by(() => this.#positional?.() ?? null)
	/** Whether the window is in positional mode. */
	get positional(): boolean {
		return this.#pos !== null
	}
	/** The whole list by place, when the layout gives it so. */
	#whole = $derived.by(() => (this.#pos ? null : this.#wholeNow()))
	items = $derived.by((): T[] => {
		if (this.#pos) return []
		const whole = this.#whole
		return whole ? Array.from({ length: whole.count }, (_, i) => whole.at(i)) : this.#items()
	})
	index = $derived(new Map(this.items.map((it, i) => [it.key, i])))
	/** How many items there are, in either mode. */
	get count(): number {
		return this.#pos?.count ?? this.#whole?.count ?? this.items.length
	}
	/** The item at position i (0 ≤ i < count), in either mode. */
	at(i: number): T {
		const list = this.#pos ?? this.#whole
		return list ? list.at(i) : this.items[i]
	}
	/** Where an item is by its key, -1 when unknown. */
	keyIndex(key: string): number {
		return this.#pos ? this.#pos.indexOf(key) : this.#find(key)
	}
	#find = $derived.by((): ((key: string) => number) => {
		const whole = this.#whole
		if (whole) return (key) => whole.indexOf(key)
		const index = this.index
		return (key) => index.get(key) ?? -1
	})
	on = $derived(this.count > this.threshold || this.#windowed())

	/** Each item's estimate, worked out again only when the items (or what the estimate reads) change. */
	#est = $derived.by((): Estimates => {
		if (this.#pos) return mostly(0, 0)
		const whole = this.#whole
		if (whole) return mostly(whole.count, whole.estimate, whole.odd)
		const list = this.items
		const est = new Float64Array(list.length)
		for (let i = 0; i < list.length; i++) est[i] = this.#estimate(list[i])
		return listed(est)
	})

	/**
	 * The height an item not drawn yet counts as, by its estimate: the average of the drawn items
	 * with that estimate, taken again only once twice as many have been drawn (or far fewer, for
	 * another list). Taken again on every measure, the average moved every undrawn item a little
	 * whenever a row of another height came into view, so in a list of mixed heights the whole
	 * height, and the scrollbar with it, changed on most frames of a scroll; this way only the
	 * new rows' own heights move it, and the average a handful of times over the whole list.
	 */
	#settled = new Map<number, { avg: number; count: number }>()

	/** What items of each estimate have come out at, on average: for `startLike`. */
	get averages(): Averages {
		return new Map(this.#settled)
	}

	/**
	 * Counts the items as tall as another window's came out (its `averages`) until enough of its own
	 * are measured, so a list shown again draws no more at first than it needs. Call before it's drawn.
	 */
	startLike(averages: Averages) {
		if (this.#heights.size) return
		for (const [estimate, was] of averages) this.#settled.set(estimate, was)
		this.#laid = null
		this.#version++
	}

	/**
	 * Puts the item `key` where `top` says, px from the list's start (it's given where the item is
	 * now), by counting the items not drawn yet as that much taller or shorter: for lists that scroll
	 * together, so they're as level as they were. `drawn`: how many are drawn there, for when none
	 * are yet. False when it's there already, or can't be put there: every item above it has been
	 * drawn, it's so near the start that they'd have no height, or so far that they'd each be many
	 * times the tallest there is.
	 */
	putAt(key: string, top: (now: number) => number, drawn = this.#heights.size): boolean {
		const list = this.#pos ?? this.#whole
		const at = this.keyIndex(key)
		if (!list || list.odd?.length || at < 1 || this.fixed || !this.on) return false
		const now = this.#geo.off(at)
		const by = top(now) - now
		if (Math.abs(by) <= 0.5) return false
		let unseen = at
		let tallest = list.estimate
		for (const [k, h] of this.#heights) {
			const i = this.keyIndex(k)
			if (i >= 0 && i < at) unseen--
			if (h > tallest) tallest = h
		}
		const avg = (this.#settled.get(list.estimate)?.avg ?? list.estimate) + by / unseen
		if (!unseen || avg < 1 || avg > 8 * tallest) return false
		this.#settled.set(list.estimate, { avg, count: Math.max(1, drawn) })
		this.#laid = null
		this.#version++
		return true
	}

	/** Where each item starts as measured so far, kept from one measure to the next while the items are the same. */
	#laid: { est: Estimates; at: RowOffsets } | null = null
	/** The keys measured since `#laid` took heights in. */
	#changed = new Set<string>()
	#lay(): RowOffsets {
		// Made again with the items.
		const est = this.#est
		void this.#version
		const above = this.#hold
		const was = this.#laid
		const changed = this.#changed
		this.#changed = new Set()
		if (was?.est === est) was.at.update(changed, above)
		else this.#laid = { est, at: new RowOffsets(est, (i) => this.at(i).key, this.#find, this.#heights, this.#settled, above) }
		return this.#laid!.at
	}

	/** Where each item starts: offsets[i], and the whole height at offsets[n]. Made when read; the window itself asks `#geo`. */
	offsets = $derived.by(() => {
		if (this.#pos) return new Float64Array(1)
		const g = this.#geo
		const off = new Float64Array(g.n + 1)
		for (let i = 0; i <= g.n; i++) off[i] = g.off(i)
		return off
	})

	/**
	 * Positional: the items of a known height in index order (the measured ones, and the odd ones as
	 * given until they are), and every measured height's sum. Apart from `#posGeo`, so holding a row
	 * in place doesn't look every row seen up again.
	 */
	#known = $derived.by((): { at: number[]; height: number[]; sum: number; count: number } | null => {
		const pos = this.#pos
		if (!pos || this.fixed) return null
		void this.#version
		const n = Math.max(0, pos.count)
		const found = new Map<number, number>()
		for (const [i, m] of pos.odd ?? []) if (i < n) found.set(i, m)
		let sum = 0
		for (const [key, m] of this.#heights) {
			sum += m
			const i = pos.indexOf(key)
			if (i >= 0 && i < n) found.set(i, m)
		}
		const at = [...found.keys()].sort((a, b) => a - b)
		return { at, height: at.map((i) => found.get(i)!), sum, count: this.#heights.size }
	})

	/**
	 * Positional offsets: every item the settled height, except those measured otherwise, held as
	 * (index, difference) in index order with their running sums. Built from the heights kept
	 * (at most KEEP_HEIGHTS), never from the count.
	 */
	#posGeo = $derived.by((): Geo | null => {
		const pos = this.#pos
		if (!pos) return null
		const n = Math.max(0, pos.count)
		const odd = pos.odd ?? []
		if (this.fixed) {
			this.#forget()
			return even(n, pos.estimate, odd)
		}
		const { at, height, sum, count } = this.#known!
		const was = this.#settled.get(pos.estimate)
		if (count && (!was || count >= was.count * 2 || count * 2 < was.count)) this.#settled.set(pos.estimate, { avg: sum / count, count })
		const h = this.#settled.get(pos.estimate)?.avg ?? pos.estimate
		const above = this.#hold
		const split = above?.index ?? 0
		const hAbove = (split && above!.avg.get(pos.estimate)) || h
		/** Where item i starts before the measured ones: those above the split count as they did. */
		const base = (i: number) => (i <= split ? i * hAbove : split * hAbove + (i - split) * h)
		const marks = new Float64Array(at.length)
		const pre = new Float64Array(at.length + 1)
		let k = 0
		for (let j = 0; j < at.length; j++) {
			const d = height[j] - (at[j] < split ? hAbove : h)
			if (Math.abs(d) > 0.5) (marks[k] = at[j]), (pre[k + 1] = pre[k] + d), k++
		}
		return marked(n, base, k, marks, pre)
	})

	/** Forgets the heights measured before the heights were fixed: they may be out of date when measuring starts again. */
	#forget() {
		this.#heights.clear()
		this.#settled.clear()
		this.#changed.clear()
		this.#laid = null
	}

	/** The layout last worked out, and the last one with the other `fixed`, for the scroller to keep its place by. */
	#seen: { fixed: boolean; geo: Geo } | null = null
	#before: Geo | null = null

	/** How the window lays out, in either mode. */
	#geo = $derived.by((): Geo => {
		const fixed = this.fixed
		const pg = this.#posGeo
		let g: Geo
		if (pg) g = pg
		else if (fixed) {
			this.#forget()
			const whole = this.#whole
			if (whole) {
				const { off, ...rest } = even(whole.count, whole.estimate, whole.odd ?? [])
				// NaN past the end, as from the items' own offsets.
				g = { ...rest, off: (i) => (i <= whole.count ? off(i) : NaN) }
			} else {
				const est = this.#est
				const n = est.n
				const off = new Float64Array(n + 1)
				for (let i = 0; i < n; i++) off[i + 1] = off[i] + est.of(i)
				g = { n, total: off[n], off: (i) => off[i], find: (y) => upper(off, y) }
			}
		} else {
			const at = this.#lay()
			g = { n: at.n, total: at.off(at.n), off: at.off, find: at.find }
		}
		if (this.#seen && this.#seen.fixed !== fixed) this.#before = this.#seen.geo
		this.#seen = { fixed, geo: g }
		return g
	})

	/**
	 * How many px of the list one px of scroll stands for: 1, unless a positional list is taller than
	 * MAX_SCROLL (then drawn MAX_SCROLL tall, its scroll position scaled to the whole).
	 */
	scale = $derived.by(() => this.#scaleOf(this.#geo))
	#scaleOf(g: Geo): number {
		if (!this.#pos || g.total <= MAX_SCROLL) return 1
		const view = this.viewH || 800
		return (g.total - view) / Math.max(1, MAX_SCROLL - view)
	}
	/** The list's height as drawn: its whole height, or MAX_SCROLL past it. */
	get drawnHeight(): number {
		return this.scale === 1 ? this.#geo.total + this.#adjust(this.scrollTop - this.origin) : MAX_SCROLL
	}
	/** The list's own scroll position (`s` scaled past MAX_SCROLL), before anchoring. */
	#base(s: number) {
		return s <= 0 || this.scale === 1 ? s : s * this.scale
	}
	/**
	 * Anchored: how far below their offsets the items sit at scroll position `s`: all of it from
	 * where it was taken down, none within the overscan of the top (where the first item is drawn).
	 */
	#adjust(s: number) {
		return this.#adjustOf(this.#hold, s)
	}
	#adjustOf(h: { by: number; at: number } | null, s: number) {
		if (!h || s <= this.overscan) return 0
		return s >= h.at ? h.by : (h.by * (s - this.overscan)) / (h.at - this.overscan)
	}
	/** Where in the list the scroller's content position `s` (past the origin) is. */
	#virtual(s: number) {
		return this.#base(s) - this.#adjust(s)
	}
	/** The scroller's content position (past the origin) that shows list position `v`. */
	#unvirtual(v: number) {
		const unbase = (b: number) => (b <= 0 || this.scale === 1 ? b : b / this.scale)
		const h = this.#hold
		const o = this.overscan
		if (!h || !this.#adjust(h.at) || v <= this.#virtual(o)) return unbase(v)
		if (v >= this.#virtual(h.at)) return unbase(v + h.by)
		// Between the two, the position is linear in s.
		return o + ((v - this.#virtual(o)) * (h.at - o)) / (this.#virtual(h.at) - this.#virtual(o))
	}

	/** The items near the screen, before pins. */
	#near(): [number, number, number] {
		const g = this.#geo
		const s = this.scrollTop - this.origin
		const v = this.#virtual(s)
		const o = this.#overscanNow() ?? this.overscan
		const lo = v - o
		const hi = v + (this.viewH || 800) + o
		return [Math.max(0, g.find(lo) - 1), Math.min(g.n, g.find(hi)), s - v]
	}

	/** What's near the screen, the pinned items, and the gaps around them all, worked out once a scroll. */
	#draws = $derived.by((): Draws => {
		const n = this.count
		if (!this.on) return { start: 0, end: n, pins: NO_PINS, lead: 0, range: { start: 0, end: n, top: 0, bottom: 0 } }
		const g = this.#geo
		const [start, end, shift] = this.#near()
		let from = start
		let to = end
		let pins = NO_PINS
		// A row being typed into stays drawn wherever the view scrolls, so its editor keeps the text.
		// Positional: only one within a few hundred items.
		for (const key of this.#pins()) {
			const i = key == null ? -1 : this.keyIndex(key)
			if (i < 0) continue
			if (this.#pos && (i < from - 300 || i >= to + 300)) continue
			from = Math.min(from, i)
			to = Math.max(to, i + 1)
			if ((i < start || i >= end) && !pins.includes(i)) pins = [...pins, i].sort((a, b) => a - b)
		}
		// The drawn items sit where the scroll position puts them (scaled, or held in place); the first item, at the top.
		const top = from === 0 ? 0 : Math.max(0, g.off(from) + shift)
		// Scaled, the gap below fills the rest of MAX_SCROLL.
		const bottom = this.scale !== 1 ? Math.max(0, MAX_SCROLL - top - (g.off(to) - g.off(from))) : g.total - g.off(to)
		// What a gap at the top of the list can't hold of `shift`, the gaps after the pins do.
		const lead = pins.length ? g.off(from) + shift - top : 0
		// The same objects while nothing drawn changes, so a scroll inside the drawn rows wakes
		// nothing that reads them (`drawn`, `visible`, `span`, a layout's effects).
		const was = this.#drew
		const r = was?.range
		const range = r && r.start === from && r.end === to && r.top === top && r.bottom === bottom ? r : { start: from, end: to, top, bottom }
		if (was && range === r && was.start === start && was.end === end && was.lead === lead && was.pins.length === pins.length && pins.every((i, k) => i === was.pins[k])) return was
		return (this.#drew = { start, end, pins, lead, range })
	})
	/** What `#draws` last gave (not reactive). */
	#drew: Draws | null = null

	/** The items to draw, from the first to the last of the pins and those near the screen, and the gaps above and below them. */
	range = $derived.by((): Span => this.#draws.range)

	/** The items near the screen, [start, end): `range` without the pins outside it. */
	get near(): Readonly<{ start: number; end: number }> {
		return this.#draws
	}

	/**
	 * What to draw between `range`'s two gaps, in order: the items near the screen and each pinned
	 * item where it belongs, with a gap as tall as the items left out between them. A row being typed
	 * into so costs itself however far the list is scrolled from it, never every row between.
	 *
	 * An item made again with the same fields (each `===`: a list worked out again for a row added
	 * elsewhere) keeps the part it was drawn by, so its row isn't drawn again.
	 */
	drawn = $derived.by((): readonly Part<T>[] => {
		const { start, end, pins, lead } = this.#draws
		const out: Part<T>[] = []
		if (!pins.length) for (let i = start; i < end; i++) out.push(this.#again(this.at(i)))
		else {
			const g = this.#geo
			let next = -1
			let shift = lead
			const put = (i: number) => {
				if (next >= 0 && i > next) {
					// What a short gap (two pins close together) can't hold of the shift, the next one does.
					const gap = g.off(i) - g.off(next) + shift
					out.push({ key: `gap:${this.at(i).key}`, gap: Math.max(0, gap) })
					shift = Math.min(0, gap)
				}
				out.push(this.#again(this.at(i)))
				next = i + 1
			}
			let k = 0
			for (; k < pins.length && pins[k] < start; k++) put(pins[k])
			for (let i = start; i < end; i++) put(i)
			for (; k < pins.length; k++) put(pins[k])
		}
		// The same list while the same is drawn: heights just measured move the gaps around it, not the rows.
		const was = this.#drawn
		if (was && sameParts(was, out)) return was
		this.#lately = new Map()
		for (const p of out) if ('item' in p) this.#lately.set(p.key, p)
		return (this.#drawn = out)
	})
	#drawn: readonly Part<T>[] | null = null
	/** The items `drawn` last gave, by key. */
	#lately = new Map<string, { key: string; item: T }>()
	/** The part an item is drawn by: the last one, while the item says the same. */
	#again(item: T): Part<T> {
		const was = this.#lately.get(item.key)
		return was && (was.item === item || sameFields(was.item, item)) ? was : { key: item.key, item }
	}

	visible = $derived.by((): T[] => {
		const { start, end } = this.range
		if (!this.#pos && !this.#whole) return this.items.slice(start, end)
		const out: T[] = []
		for (let i = start; i < end; i++) out.push(this.at(i))
		// The same list while the same items are drawn (a window arriving elsewhere wakes nothing here).
		const was = this.#visible
		if (was && was.length === out.length && out.every((it, k) => it === was[k])) return was
		return (this.#visible = out)
	})
	#visible: T[] | null = null

	// An item's part stays the same object while the item does, so a scroll (a new list of parts)
	// wakes only the gaps, not every drawn row.
	#partOf = new WeakMap<T, Part<T>>()
	#part(item: T): Part<T> {
		let p = this.#partOf.get(item)
		if (!p) this.#partOf.set(item, (p = { key: item.key, item }))
		return p
	}

	/**
	 * What to draw, in order: the items near the screen and each pinned item where it belongs, with
	 * a gap between them as tall as the items it stands for (never the items between a far pin and
	 * the screen, as `range` does). Every item, with no gaps, under the threshold.
	 */
	parts = $derived.by((): Part<T>[] => {
		const n = this.count
		if (!this.on) {
			const out: Part<T>[] = []
			for (let i = 0; i < n; i++) out.push(this.#part(this.at(i)))
			return out
		}
		const g = this.#geo
		const [start, end, shift] = this.#near()
		const at: number[] = []
		for (const key of this.#pins()) {
			const i = key == null ? -1 : this.keyIndex(key)
			if (i >= 0 && (i < start || i >= end) && !at.includes(i)) at.push(i)
		}
		for (let i = start; i < end; i++) at.push(i)
		at.sort((a, b) => a - b)
		const out: Part<T>[] = []
		let prev = 0
		// The first gap takes the shift (the drawn items sit where the scroll puts them) and, scaled, the last the rest.
		let used = 0
		for (const i of at) {
			if (i > prev) {
				let gap = g.off(i) - g.off(prev)
				if (prev === 0) gap = Math.max(0, gap + shift)
				out.push({ key: `gap:${this.at(i).key}`, gap })
				used += gap
			}
			const it = this.at(i)
			out.push(this.#part(it))
			used += g.off(i + 1) - g.off(i)
			prev = i + 1
		}
		if (n > prev) out.push({ key: 'gap:end', gap: this.scale !== 1 ? Math.max(0, MAX_SCROLL - used) : g.total - g.off(prev) })
		// The same list while the same parts are drawn, so a scroll inside them wakes nothing.
		const was = this.#parts
		return was && sameParts(was, out) ? was : (this.#parts = out)
	})
	#parts: Part<T>[] | null = null

	/** The drawn part of items a…b (one group's rows): which ones, and their own gaps. Anchored, `shift` px go above the first span. */
	span(a: number, b: number): Span {
		const r = this.range
		const start = Math.min(b, Math.max(a, r.start))
		const end = Math.max(start, Math.min(b, r.end))
		const g = this.#geo
		// Scaled (a positional list is one span): the range's own gaps.
		if (this.scale !== 1 && a === 0 && b >= g.n) return r
		return { start, end, top: g.off(start) - g.off(a), bottom: g.off(b) - g.off(end) }
	}

	/** Anchored: how far below their offsets the items sit, px (above them when negative), for a layout that draws by `span`. */
	shift = $derived.by(() => (this.on && this.scale === 1 ? this.#adjust(this.scrollTop - this.origin) : 0))

	/** An item's height: its estimate with fixed heights, else as last measured if it has been drawn (not reactive). */
	heightOf(key: string): number | undefined {
		if (!this.fixed) return this.#heights.get(key)
		if (this.#pos) {
			const i = this.#pos.odd?.length ? this.#pos.indexOf(key) : -1
			return this.#pos.odd?.find((o) => o[0] === i)?.[1] ?? this.#pos.estimate
		}
		const i = this.keyIndex(key)
		return i < 0 ? undefined : this.#est.of(i)
	}

	/** The element that scrolls, once attached. */
	get element(): HTMLElement | null {
		return this.#scroller
	}

	/** The index of the item at `y` in the scroller's content (its scrollTop for the one at the top). */
	indexAt(y: number): number {
		return Math.min(this.count - 1, Math.max(0, this.#geo.find(this.#virtual(y - this.origin)) - 1))
	}

	/**
	 * The item at the top of the screen, by key, and how far into it the screen starts: what
	 * `toKey` puts back once the list has changed under it (rows sorted in above the screen).
	 * `under` is how much of the top the layout covers (a sticky header): the item is the first
	 * one seen below it, and `into` is negative when the screen starts above that item. Null at the
	 * very top, where new rows above should show.
	 */
	topKey(under = 0): { key: string; into: number } | null {
		const s = this.scrollTop - this.origin
		if (s <= 0 || !this.count) return null
		const v = this.#virtual(s)
		const i = Math.min(this.count - 1, Math.max(0, this.#geo.find(v + under) - 1))
		return { key: this.at(i).key, into: v - this.#geo.off(i) }
	}

	/**
	 * For a list that changes under a scroll: which of the rows that were on the screen (`rows`, top first, each with its place in the list) stays where it was, or
	 * undefined where none did. The first that didn't move itself, as a browser's own scroll anchoring has it: a row renamed in a sorted list, or listed first once it's
	 * picked, isn't followed to its new place, and in a list turned round none is. `was` lists the ids before the change, `places` where each is now.
	 */
	static stays<R extends { id: string; index: number }>(rows: readonly R[], was: readonly string[], places: ReadonlyMap<string, number>): R | undefined {
		if (!rows.some((r) => places.has(r.id))) return undefined
		const now = Int32Array.from(was, (id) => places.get(id) ?? -1)
		// How many rows each has changed sides with: all it went past for one that moved, that one for the others.
		const crossed = rows.map(({ index }) => {
			const at = now[index]
			let n = at < 0 ? Infinity : 0
			for (let i = 0; at >= 0 && i < now.length; i++) if (now[i] >= 0 && i !== index && now[i] < at !== i < index) n++
			return n
		})
		const least = Math.min(...crossed)
		return least * 4 > now.length ? undefined : rows[crossed.findIndex((n) => n <= least + 1)]
	}

	/**
	 * Scrolls so the item `key` is where `topKey` found it, if it's moved; the list's own scroll
	 * otherwise stays. Called before the list is drawn, it starts there: the items at its top are
	 * then never drawn first. `ahead`: heights just taken in (`measureNow`) may put it further down
	 * than the gaps drawn let it scroll, so the items there are drawn for it now, and the caller
	 * scrolls once they are.
	 */
	toKey(key: string, into: number, ahead = false) {
		const sc = this.#scroller
		const i = this.keyIndex(key)
		if (i < 0) return
		const top = this.origin + this.#unvirtual(this.#geo.off(i) + into)
		if (!sc) {
			this.scrollTop = Math.max(0, top)
			this.#start = true
			return
		}
		// The scroll position as last read (each scroll's), not the scroller's own: reading that
		// after a change to the items would lay the page out there and then, once a part.
		if (Math.abs(top - this.scrollTop) <= 0.5 && !this.#ahead) return
		this.#ahead = ahead
		sc.scrollTop = top
		this.scrollTop = ahead ? Math.max(0, top) : sc.scrollTop
	}

	/** Drawn for a scroll position its scroller hasn't got to (`toKey`). */
	#ahead = false
	/** Told where to start before it had a scroller (`toKey`). */
	#start = false

	/** On the element that scrolls. */
	scroller = (el: HTMLElement) => {
		this.#scroller = el
		if (this.#start) {
			this.#start = false
			// Unless it's been scrolled since, by what shares the scroller.
			if (!el.scrollTop) el.scrollTop = untrack(() => this.scrollTop)
		}
		let warned = false
		const read = () => {
			// Read here, as the scroll comes in and before anything is drawn for it, so reading
			// these never makes the browser lay out the page again mid-frame.
			this.scrollHeight = el.scrollHeight
			this.clientHeight = el.clientHeight
			this.scrollTop = el.scrollTop
			this.#ahead = false
			// Scrolled anywhere but where it was kept: let it go.
			const k = this.#kept
			if (k && Math.abs(el.scrollTop - k.top) > 1 && Math.abs(el.scrollTop - k.set) > 1) this.#letGo()
			// Never more than the window: a scroller its parents let grow to the whole list (a flex
			// column without min-height: 0) would otherwise draw every row (haiku-11's Pokédex).
			this.viewH = Math.min(this.clientHeight, window.innerHeight || this.clientHeight)
			if (import.meta.env?.DEV && !warned && this.on && this.clientHeight > window.innerHeight && this.scrollHeight <= this.clientHeight + 1) {
				warned = true
				console.warn(
					'[@parasolui/ui/list] This list grew taller than the window instead of scrolling, so it cannot scroll and would draw every row (rule 86). Give each flex column around it `min-height: 0` (Tailwind `min-h-0`), from the DesktopShell down.',
					el,
				)
			}
			if (this.#anchor()) this.#scrolledPast()
		}
		// Untracked: what it reads changes with every scroll and part, and this runs again only when `fixed` changes.
		untrack(read)
		// Read here, so this runs again when `fixed` or `anchor` changes.
		const fixed = this.fixed
		// Off already when the window first sees it: something else that scrolls this has it so for now, and puts it back.
		const others = this.#fixedAt === undefined && el.style.overflowAnchor === 'none'
		if (!others) el.style.overflowAnchor = this.#anchor() || fixed ? 'none' : ''
		if (this.#fixedAt !== undefined && this.#fixedAt !== fixed) untrack(() => this.#keepTop())
		this.#fixedAt = fixed
		el.addEventListener('scroll', read, { passive: true })
		const ro = new ResizeObserver(() => {
			read()
			this.#place()
		})
		ro.observe(el)
		// A list that sits deep in what scrolls (a board's sub-group, below others): what holds it
		// growing or shrinking moves it, as anything above it in there does.
		const body = this.#bodyEl
		for (const c of el.children ?? []) if (c !== body && body && c.contains(body)) ro.observe(c)
		return () => {
			el.removeEventListener('scroll', read)
			ro.disconnect()
			if (this.#scroller === el) this.#scroller = null
		}
	}

	#fixedAt: boolean | undefined
	/** The item kept at the top of the screen, how far into it (a share of its height), and the scroll positions last set to put it there. */
	#kept: { i: number; into: number; top: number; set: number } | null = null

	/**
	 * Keeps the item at the top of the screen, and how far into it, where it was as `fixed` changes:
	 * the two count the items above it differently, so the same scroll position is another item.
	 * Measured again, the items' heights move it on, so it stays kept (the browser's own anchoring
	 * off meanwhile) until anything else scrolls the list.
	 */
	#keepTop() {
		const was = this.#before
		this.#before = null
		this.#kept = null
		const s = this.scrollTop - this.origin
		// The rows held were placed by the heights before; with them let go, the kept item goes where these put it.
		const held = this.#held && this.keyIndex(this.#held.key) === this.#held.index ? this.#held : null
		this.#release()
		if (!was || s <= 0) return
		const v = s * this.#scaleOf(was) - this.#adjustOf(held, s)
		const i = Math.min(was.n - 1, Math.max(0, was.find(v) - 1))
		const h = was.off(i + 1) - was.off(i)
		this.#kept = { i, into: h > 0 ? (v - was.off(i)) / h : 0, top: this.scrollTop, set: this.scrollTop }
		if (this.#scroller) this.#scroller.style.overflowAnchor = 'none'
		this.#toKept()
	}

	#letGo() {
		this.#kept = null
		if (this.#scroller) this.#scroller.style.overflowAnchor = this.#anchor() || this.fixed ? 'none' : ''
	}

	/** Scrolls to the kept item, where the heights now put it. */
	#toKept() {
		const sc = this.#scroller
		const k = this.#kept
		if (!sc || !k) return
		const g = this.#geo
		const top = this.origin + (g.off(k.i) + k.into * (g.off(k.i + 1) - g.off(k.i))) / this.scale
		k.top = top
		if (Math.abs(top - this.scrollTop) <= 0.5) return
		this.scrollTop = top
		// Once the gaps for the new place are drawn, so the scroller is tall enough to go there.
		void tick().then(() => {
			sc.scrollTop = top
			k.set = sc.scrollTop
			this.scrollTop = sc.scrollTop
		})
	}

	/** On the element the items (and the top gap) start in. */
	body = (el: HTMLElement) => {
		this.#bodyEl = el
		this.#place()
		const ro = new ResizeObserver(() => this.#place())
		if (el.parentElement) ro.observe(el.parentElement)
		return () => {
			ro.disconnect()
			if (this.#bodyEl === el) this.#bodyEl = null
		}
	}

	#place() {
		const sc = this.#scroller
		const el = this.#bodyEl
		if (!sc || !el) return
		const at = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - sc.clientTop
		if (Math.abs(at - this.origin) > 0.5) this.origin = at
	}

	#ro: ResizeObserver | null = null
	#frame = 0
	/** The drawn items' elements. */
	#keyOf = new Map<Element, { key: string; extra: number }>()

	/** Takes in a drawn item's height; whether it's another than it had. */
	#take(el: Element, box: number): boolean {
		const m = this.#keyOf.get(el)
		if (!m || !box) return false
		const h = box + m.extra
		if (Math.abs((this.#heights.get(m.key) ?? -1) - h) <= 0.5) return false
		if (!this.#heights.has(m.key)) this.#fresh.add(m.key)
		this.#changed.add(m.key)
		this.#heights.set(m.key, h)
		return true
	}

	/**
	 * Takes in the drawn items' heights now, not once the browser reports them; whether any changed.
	 * It lays the page out: for what's about to anyway, and would scroll by them.
	 */
	measureNow(): boolean {
		if (this.fixed) return false
		let changed = false
		for (const el of this.#keyOf.keys()) if (this.#take(el, el.getBoundingClientRect().height)) changed = true
		if (changed) this.#remeasured()
		return changed
	}

	/**
	 * On each drawn item: keeps its height for the gaps. `extra` is space the layout puts after the
	 * item that its box doesn't hold (a flex or grid gap), so the gaps stay the right height.
	 */
	measure = (key: string, extra = 0) => (el: HTMLElement) => {
		if (this.fixed) return
		this.#ro ??= new ResizeObserver((entries) => {
			let changed = false
			for (const e of entries) if (this.#take(e.target, e.borderBoxSize?.[0]?.blockSize ?? (e.target as HTMLElement).offsetHeight)) changed = true
			// Anchored, at once: the observer runs after layout and before paint, so rows drawn above at their estimate are never painted there.
			if (changed && this.#anchor()) this.#remeasured()
			else if (changed && !this.#frame)
				this.#frame = requestAnimationFrame(() => {
					this.#frame = 0
					this.#remeasured()
				})
		})
		this.#keyOf.set(el, { key, extra })
		this.#ro.observe(el)
		return () => {
			this.#ro?.unobserve(el)
			this.#keyOf.delete(el)
		}
	}

	/** Takes in the heights measured since the last frame; anchored, a row on the screen stays where it's drawn. */
	#remeasured() {
		this.#frame = 0
		const fresh = this.#fresh
		this.#fresh = new Set()
		// The averages the drawn rows were placed by, before these heights settle them again.
		const avgs = new Map([...this.#settled].map(([e, { avg }]) => [e, avg]))
		// While the item at the top is kept (`fixed` just changed), it's kept by the scroll position, not held.
		const r = this.#anchor() && this.on && !this.#kept ? this.#drew : null
		const s = this.scrollTop - this.origin
		const i = r && s > this.overscan ? this.#onScreen(r, fresh, s) : -1
		// Where the held row sits in the scroller's content, by the heights before these.
		const was = i < 0 ? 0 : this.#geo.off(i) + s - this.#virtual(s)
		this.#version++
		this.#toKept()
		if (i < 0) {
			// At the top the first item starts the list: nothing to hold.
			if (r || this.#kept) this.#release()
			return
		}
		const key = this.at(i).key
		const held = this.#hold
		// Every row on the screen just drawn (a jump): none was painted yet, so the rows stay where these heights put them, held from here on.
		const landed = fresh.has(key)
		const settled = () => new Map([...this.#settled].map(([e, { avg }]) => [e, avg]))
		// Held at this row first, so its offset below counts the rows above it as the hold does.
		this.#held = { by: held?.by ?? 0, at: held?.at ?? s, key, index: i, avg: held?.avg ?? (landed ? settled() : avgs) }
		if (landed) return
		const by = was - this.#geo.off(i) - s + this.#base(s)
		// More than the scroll above it can take would turn the scroll back up into rows moving down.
		const most = this.#base(s) - this.#base(this.overscan) - 1
		// Never more of the list above the screen than the list has.
		const least = this.#base(s) - this.#geo.total
		this.#held = { ...this.#held, by: Math.max(least, Math.min(by, most)), at: s }
	}

	/** Anchored: lets go of the rows held, so every item goes where its offset says. */
	#release() {
		this.#held = null
	}

	/**
	 * Anchored: the drawn row nearest the middle of the screen whose height was known when it was
	 * drawn (where it was painted, the rest went in at a guess), else the one at the middle; -1 if none is drawn there.
	 */
	#onScreen(r: { start: number; end: number }, fresh: Set<string>, s: number) {
		const g = this.#geo
		const v = this.#virtual(s)
		const view = this.viewH || 800
		const first = Math.max(r.start, g.find(v) - 1)
		const last = Math.min(r.end, g.find(v + view))
		const mid = Math.min(last - 1, Math.max(first, g.find(v + view / 2) - 1))
		if (mid < first) return -1
		for (let d = 0; mid - d >= first || mid + d < last; d++) {
			if (mid - d >= first && !fresh.has(this.at(mid - d).key)) return mid - d
			if (mid + d < last && !fresh.has(this.at(mid + d).key)) return mid + d
		}
		return mid
	}

	/** Anchored: a scroll past every drawn item draws all new ones, so they go where their offsets say. */
	#scrolledPast() {
		if (!this.#held || !this.on) return
		const [start, end] = this.#near()
		const r = this.#drew?.range
		if (r && (end <= r.start || start >= r.end)) this.#release()
	}

	/**
	 * Brings an item into view: scrolls to it when it isn't drawn, then lets the browser place it
	 * (`find` gives its element once drawn). Returns once it's on the screen.
	 */
	async reveal(key: string, find: () => Element | null | undefined) {
		const sc = this.#scroller
		const i = this.keyIndex(key)
		if (this.on && sc && i >= 0 && !find()) {
			// Its middle on the screen's middle, in the list's own px (scaled back past MAX_SCROLL).
			// Every drawn item changes: nothing on screen to hold in place.
			this.#release()
			const v = this.#geo.off(i) - sc.clientHeight / 2
			sc.scrollTop = Math.max(0, this.origin + this.#unvirtual(v))
			this.scrollTop = sc.scrollTop
			await tick()
		}
		find()?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
	}
}

/** Whether two items hold the same values under the same names. */
function sameFields(a: object, b: object): boolean {
	const x = a as Record<string, unknown>
	const y = b as Record<string, unknown>
	let extra = 0
	for (const n in x) {
		if (x[n] !== y[n] || (x[n] === undefined && !(n in y))) return false
		extra--
	}
	for (const _ in y) extra++
	return !extra
}

/** Whether two lists of parts draw the same: the same items, the same gaps. */
const sameParts = <T>(a: readonly Part<T>[], b: readonly Part<T>[]) =>
	a.length === b.length &&
	b.every((p, i) => {
		const q = a[i]
		return p === q || ('gap' in p && 'gap' in q && p.key === q.key && p.gap === q.gap)
	})

/** The first index whose offset is past `y`. */
function upper(off: Float64Array, y: number) {
	let lo = 0
	let hi = off.length
	while (lo < hi) {
		const mid = (lo + hi) >> 1
		if (off[mid] <= y) lo = mid + 1
		else hi = mid
	}
	return lo
}
