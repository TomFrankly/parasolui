/**
 * Draws only the rows near the screen (design rule 86). A layout lists its items in order
 * (rows, and group headers between them), each with a key; the window says which of them to draw
 * and how tall the gaps above and below are, from each item's measured height (an estimate until
 * it has been drawn once). Under `threshold` items every item draws, so a short view is plain DOM
 * (find-in-page, no spacers).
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
 * `reveal(key)` scrolls an item that isn't drawn into view, so keyboard moves never lose it.
 *
 * **Positional mode** (`positional`), for a list far longer than anything holds (a paged source's
 * 387,803 rows): the window is given a count, the item at a position (made only for the ones
 * drawn), where a key sits (-1 when unknown) and one estimated height. Offsets are arithmetic,
 * count × the height plus the difference of each measured item that isn't that height, so nothing
 * costs the whole list: no Map of every key, no offsets array. `items` and `index` are then empty;
 * `count` and `at(i)` work in both modes.
 *
 * A browser caps an element's height (about 33.5 million px in Chrome, 17.9 million in Firefox).
 * A positional list taller than `MAX_SCROLL` px is drawn `MAX_SCROLL` tall and its scroll position
 * scaled: scrolled to y, the window shows the items at y × (height − view) / (MAX_SCROLL − view),
 * so the thumb's place is the list's (a thumb dragged to the middle shows the middle rows) and a
 * wheel moves that many times as far (`scale`, 1 below the cap).
 *
 * **Fixed heights** (`fixed`), while every item is known to be exactly its estimate (a table with no
 * wrapped column): an item's offset is the sum of the estimates before it (index × the height in a
 * positional list), nothing is measured, so no gap ever changes under a drawn item, and the browser's
 * scroll anchoring is off on the scroller, as there is nothing above the screen for it to hold.
 */
import { tick, untrack } from 'svelte'

export type Span = { start: number; end: number; top: number; bottom: number }

/** A positional list (RowWindow's `positional`): read in a derived, so it can change as data comes. */
export type Positional<T> = {
	/** How many items there are. */
	count: number
	/** The item at position i (0 ≤ i < count), made when asked. The same object for the same item keeps a drawn row. */
	at(i: number): T
	/** Where an item is by its key, -1 when unknown (not held): pins and `reveal` resolve keys through it. */
	indexOf(key: string): number
	/** The height an item counts as until it's drawn. */
	estimate: number
}

/** The tallest a positional list is drawn, px: past it, the scroll position is scaled (Firefox caps an element at about 17.9 million px). */
export const MAX_SCROLL = 15_000_000
/** Measured heights a positional window keeps (the latest), so they never grow with the list. */
const KEEP_HEIGHTS = 5000

/** How a window lays out: item i's offset, the item at an offset, the whole height. */
type Geo = { n: number; total: number; off(i: number): number; find(y: number): number }
/** One thing `parts` draws: an item, or a gap as tall as the items it stands for. */
export type Part<T> = { key: string; item: T } | { key: string; gap: number }

export class RowWindow<T extends { key: string }> {
	/** Above this many items, only those near the screen draw. */
	threshold = 150
	/** How far past the screen to draw, in px, so a quick scroll doesn't show the gaps. */
	overscan = 600
	#items: () => T[] = () => []
	#estimate: (item: T) => number = () => 0
	#pins: () => (string | null | undefined)[] = () => []
	#positional: (() => Positional<T> | null) | null = null
	#fixed: () => boolean = () => false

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

	constructor(
		items: () => T[],
		estimate: (item: T) => number,
		opts: { threshold?: number; overscan?: number; pins?: () => (string | null | undefined)[]; /** Positional mode while it gives a list (see above); `items` is then not read. */ positional?: () => Positional<T> | null; /** Fixed heights while it gives true (see above). */ fixed?: () => boolean } = {},
	) {
		this.#items = items
		this.#estimate = estimate
		this.threshold = opts.threshold ?? 150
		this.overscan = opts.overscan ?? 600
		this.#pins = opts.pins ?? (() => [])
		this.#positional = opts.positional ?? null
		this.#fixed = opts.fixed ?? (() => false)
	}

	/** Whether every item is exactly its estimate, so nothing is measured (see above). */
	fixed = $derived.by(() => this.#fixed())

	/** The positional list, when in positional mode. */
	#pos = $derived.by(() => this.#positional?.() ?? null)
	/** Whether the window is in positional mode. */
	get positional(): boolean {
		return this.#pos !== null
	}
	items = $derived.by(() => (this.#pos ? [] : this.#items()))
	index = $derived(new Map(this.items.map((it, i) => [it.key, i])))
	/** How many items there are, in either mode. */
	get count(): number {
		return this.#pos ? this.#pos.count : this.items.length
	}
	/** The item at position i (0 ≤ i < count), in either mode. */
	at(i: number): T {
		return this.#pos ? this.#pos.at(i) : this.items[i]
	}
	/** Where an item is by its key, -1 when unknown. */
	keyIndex(key: string): number {
		return this.#pos ? this.#pos.indexOf(key) : (this.index.get(key) ?? -1)
	}
	on = $derived(this.count > this.threshold)

	/** Each item's estimate, worked out again only when the items (or what the estimate reads) change. */
	#est = $derived.by(() => {
		if (this.#pos) return new Float64Array(0)
		const list = this.items
		const est = new Float64Array(list.length)
		for (let i = 0; i < list.length; i++) est[i] = this.#estimate(list[i])
		return est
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

	/** Where each item starts: offsets[i], and the whole height at offsets[n]. */
	offsets = $derived.by(() => {
		if (this.#pos) return new Float64Array(1)
		const list = this.items
		const n = list.length
		const est = this.#est
		if (this.fixed) {
			this.#forget()
			const off = new Float64Array(n + 1)
			for (let i = 0; i < n; i++) off[i + 1] = off[i] + est[i]
			return off
		}
		void this.#version
		const heights = this.#heights
		const off = new Float64Array(n + 1)
		const h = new Float64Array(n).fill(-1)
		const sums = new Map<number, [number, number]>()
		const took = (i: number, m: number) => {
			h[i] = m
			const s = sums.get(est[i])
			if (s) (s[0] += m), s[1]++
			else sums.set(est[i], [m, 1])
		}
		// Far fewer items are measured than listed in a long list: look each measured one up (a
		// measure that changes one height costs the heights drawn, not a lookup per item).
		if (heights.size < n) {
			const index = this.index
			for (const [key, m] of heights) {
				const i = index.get(key)
				if (i !== undefined) took(i, m)
			}
		} else
			for (let i = 0; i < n; i++) {
				const m = heights.get(list[i].key)
				if (m !== undefined) took(i, m)
			}
		for (const [e, [sum, count]] of sums) {
			const was = this.#settled.get(e)
			// Settle again when twice as many are drawn, or when far fewer are (another list).
			if (!was || count >= was.count * 2 || count * 2 < was.count) this.#settled.set(e, { avg: sum / count, count })
		}
		// Estimates repeat (a row's, a group header's): look the last one's height up once.
		let lastEst = NaN
		let lastH = 0
		for (let i = 0; i < n; i++) {
			if (h[i] >= 0) off[i + 1] = off[i] + h[i]
			else {
				if (est[i] !== lastEst) (lastEst = est[i]), (lastH = this.#settled.get(lastEst)?.avg ?? lastEst)
				off[i + 1] = off[i] + lastH
			}
		}
		return off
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
		if (this.fixed) {
			this.#forget()
			const h = pos.estimate
			// The first index whose offset is past y.
			return { n, total: n * h, off: (i) => i * h, find: (y) => Math.min(n + 1, Math.max(0, Math.floor(y / h) + 1)) }
		}
		void this.#version
		let sum = 0
		let count = 0
		for (const m of this.#heights.values()) (sum += m), count++
		const was = this.#settled.get(pos.estimate)
		if (count && (!was || count >= was.count * 2 || count * 2 < was.count)) this.#settled.set(pos.estimate, { avg: sum / count, count })
		const h = this.#settled.get(pos.estimate)?.avg ?? pos.estimate
		const marks: [number, number][] = []
		for (const [key, m] of this.#heights) {
			if (Math.abs(m - h) <= 0.5) continue
			const i = pos.indexOf(key)
			if (i >= 0 && i < n) marks.push([i, m - h])
		}
		marks.sort((a, b) => a[0] - b[0])
		const at = new Float64Array(marks.length)
		// pre[k]: the differences of the first k marks.
		const pre = new Float64Array(marks.length + 1)
		for (let k = 0; k < marks.length; k++) (at[k] = marks[k][0]), (pre[k + 1] = pre[k] + marks[k][1])
		/** How many marks sit before index i. */
		const before = (i: number) => {
			let lo = 0
			let hi = at.length
			while (lo < hi) {
				const mid = (lo + hi) >> 1
				if (at[mid] < i) lo = mid + 1
				else hi = mid
			}
			return lo
		}
		const off = (i: number) => i * h + pre[before(i)]
		const total = off(n)
		return {
			n,
			total,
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
	})

	/** Forgets the heights measured before the heights were fixed: they may be out of date when measuring starts again. */
	#forget() {
		this.#heights.clear()
		this.#settled.clear()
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
		else {
			const off = this.offsets
			const n = this.items.length
			g = { n, total: off[n], off: (i) => off[i], find: (y) => upper(off, y) }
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
		return Math.min(this.#geo.total, this.scale === 1 ? Infinity : MAX_SCROLL)
	}
	/** Where in the list the scroller's content position `s` (past the origin) is. */
	#virtual(s: number) {
		return s <= 0 || this.scale === 1 ? s : s * this.scale
	}

	/** The items near the screen, before pins. */
	#near(): [number, number, number] {
		const g = this.#geo
		const s = this.scrollTop - this.origin
		const v = this.#virtual(s)
		const lo = v - this.overscan
		const hi = v + (this.viewH || 800) + this.overscan
		return [Math.max(0, g.find(lo) - 1), Math.min(g.n, g.find(hi)), s - v]
	}

	/** The items to draw, and the gaps above and below them. */
	range = $derived.by((): Span => {
		const n = this.count
		if (!this.on) return { start: 0, end: n, top: 0, bottom: 0 }
		const g = this.#geo
		let [start, end, shift] = this.#near()
		// A row being typed into stays drawn wherever the view scrolls, so its editor keeps the text.
		// Positional: only one within a few hundred items, never every item between it and the screen.
		for (const key of this.#pins()) {
			const i = key == null ? -1 : this.keyIndex(key)
			if (i < 0) continue
			if (this.#pos && (i < start - 300 || i >= end + 300)) continue
			start = Math.min(start, i)
			end = Math.max(end, i + 1)
		}
		let top = g.off(start)
		let bottom = g.total - g.off(end)
		if (this.scale !== 1) {
			// Scaled: the drawn items sit where the scroll position puts them, the gaps fill the rest.
			top = Math.max(0, top + shift)
			bottom = Math.max(0, MAX_SCROLL - top - (g.off(end) - g.off(start)))
		}
		// The same object while nothing drawn changes, so a scroll inside the drawn rows wakes
		// nothing that reads it (`visible`, `span`, a layout's effects).
		const was = this.#range
		if (was && was.start === start && was.end === end && was.top === top && was.bottom === bottom) return was
		return (this.#range = { start, end, top, bottom })
	})
	#range: Span | null = null

	visible = $derived.by((): T[] => {
		const { start, end } = this.range
		if (!this.#pos) return this.items.slice(start, end)
		const out: T[] = []
		for (let i = start; i < end; i++) out.push(this.#pos.at(i))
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
		// Scaled, the first gap takes the shift (the drawn items sit where the scroll puts them) and the last the rest.
		let used = 0
		for (const i of at) {
			if (i > prev) {
				let gap = g.off(i) - g.off(prev)
				if (this.scale !== 1 && prev === 0) gap = Math.max(0, gap + shift)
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
		if (was && was.length === out.length && out.every((p, i) => p === was[i] || ('gap' in p && 'gap' in was[i] && p.key === was[i].key && p.gap === (was[i] as { gap: number }).gap))) return was
		return (this.#parts = out)
	})
	#parts: Part<T>[] | null = null

	/** The drawn part of items a…b (one group's rows): which ones, and their own gaps. */
	span(a: number, b: number): Span {
		const r = this.range
		const start = Math.min(b, Math.max(a, r.start))
		const end = Math.max(start, Math.min(b, r.end))
		const g = this.#geo
		// Scaled (a positional list is one span): the range's own gaps.
		if (this.scale !== 1 && a === 0 && b >= g.n) return r
		return { start, end, top: g.off(start) - g.off(a), bottom: g.off(b) - g.off(end) }
	}

	/** An item's height: its estimate with fixed heights, else as last measured if it has been drawn (not reactive). */
	heightOf(key: string): number | undefined {
		if (!this.fixed) return this.#heights.get(key)
		if (this.#pos) return this.#pos.estimate
		const i = this.keyIndex(key)
		return i < 0 ? undefined : this.#est[i]
	}

	/** The element that scrolls, once attached. */
	get element(): HTMLElement | null {
		return this.#scroller
	}

	/** The index of the item at `y` in the scroller's content (its scrollTop for the one at the top). */
	indexAt(y: number): number {
		return Math.min(this.count - 1, Math.max(0, this.#geo.find(this.#virtual(y - this.origin)) - 1))
	}

	/** On the element that scrolls. */
	scroller = (el: HTMLElement) => {
		this.#scroller = el
		let warned = false
		const read = () => {
			// Read here, as the scroll comes in and before anything is drawn for it, so reading
			// these never makes the browser lay out the page again mid-frame.
			this.scrollHeight = el.scrollHeight
			this.clientHeight = el.clientHeight
			this.scrollTop = el.scrollTop
			// Scrolled anywhere but where it was kept: let it go.
			const k = this.#kept
			if (k && Math.abs(el.scrollTop - k.top) > 1 && Math.abs(el.scrollTop - k.set) > 1) this.#letGo()
			// Never more than the window: a scroller its parents let grow to the whole list (a flex
			// column without min-height: 0) would otherwise draw every row (haiku-11's Pokédex).
			this.viewH = Math.min(this.clientHeight, window.innerHeight || this.clientHeight)
			if (import.meta.env?.DEV && !warned && this.on && this.clientHeight > window.innerHeight && this.scrollHeight <= this.clientHeight + 1) {
				warned = true
				console.warn(
					'[@parasolui/ui/row-window] This list grew taller than the window instead of scrolling, so it cannot scroll and would draw every row (rule 86). Give each flex column around it `min-height: 0` (Tailwind `min-h-0`), from the DesktopShell down.',
					el,
				)
			}
		}
		read()
		// Read here, so this runs again when `fixed` changes.
		const fixed = this.fixed
		el.style.overflowAnchor = fixed ? 'none' : ''
		if (this.#fixedAt !== undefined && this.#fixedAt !== fixed) untrack(() => this.#keepTop())
		this.#fixedAt = fixed
		el.addEventListener('scroll', read, { passive: true })
		const ro = new ResizeObserver(() => {
			read()
			this.#place()
		})
		ro.observe(el)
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
		if (!was || s <= 0) return
		const v = s * this.#scaleOf(was)
		const i = Math.min(was.n - 1, Math.max(0, was.find(v) - 1))
		const h = was.off(i + 1) - was.off(i)
		this.#kept = { i, into: h > 0 ? (v - was.off(i)) / h : 0, top: this.scrollTop, set: this.scrollTop }
		if (this.#scroller) this.#scroller.style.overflowAnchor = 'none'
		this.#toKept()
	}

	#letGo() {
		this.#kept = null
		if (this.#scroller) this.#scroller.style.overflowAnchor = this.fixed ? 'none' : ''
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
	#keyOf = new WeakMap<Element, { key: string; extra: number }>()

	/**
	 * On each drawn item: keeps its height for the gaps. `extra` is space the layout puts after the
	 * item that its box doesn't hold (a flex or grid gap), so the gaps stay the right height.
	 */
	measure = (key: string, extra = 0) => (el: HTMLElement) => {
		if (this.fixed) return
		this.#ro ??= new ResizeObserver((entries) => {
			let changed = false
			for (const e of entries) {
				const m = this.#keyOf.get(e.target)
				if (m === undefined) continue
				const k = m.key
				const box = e.borderBoxSize?.[0]?.blockSize ?? (e.target as HTMLElement).offsetHeight
				if (!box) continue
				const h = box + m.extra
				if (Math.abs((this.#heights.get(k) ?? -1) - h) > 0.5) {
					this.#heights.set(k, h)
					changed = true
				}
			}
			if (changed && !this.#frame)
				this.#frame = requestAnimationFrame(() => {
					this.#frame = 0
					this.#version++
					this.#toKept()
				})
		})
		this.#keyOf.set(el, { key, extra })
		this.#ro.observe(el)
		return () => this.#ro?.unobserve(el)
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
			const v = this.#geo.off(i) - sc.clientHeight / 2
			sc.scrollTop = Math.max(0, this.origin + (v <= 0 ? v : v / this.scale))
			this.scrollTop = sc.scrollTop
			await tick()
		}
		find()?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
	}
}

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
