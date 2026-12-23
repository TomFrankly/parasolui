/**
 * Where each item of a long list starts, kept as rows are measured: the heights are added up in
 * blocks, so a row measured on a scroll costs its block and the blocks after it, not the list.
 */

/** Items to a block, as a power of two: a list of n costs n / 256 sums past the block. */
const BITS = 8
const SIZE = 1 << BITS

/** The height the undrawn items of each estimate count as, and how many drawn ones it's from. */
export type Settled = Map<number, { avg: number; count: number }>
/**
 * The items above `index` that aren't measured count as `avg` says, by estimate, and not as
 * `Settled` does. With item `index` measured, so do those after it, up to one of another estimate.
 */
export type Above = { index: number; avg: ReadonlyMap<number, number> }

export class RowOffsets {
	readonly n: number
	#est: Float64Array
	/** Whether every item has the same estimate. */
	#same: boolean
	#key: (i: number) => string
	#find: (key: string) => number
	#heights: ReadonlyMap<string, number>
	#settled: Settled
	/** What's held, `index` moved on to the first item that counts as settled. */
	#above: Above | null = null
	/** Each item's start in its block, each block's height, and each block's start in the list (the whole height last). */
	#at: Float64Array
	#size: Float64Array
	#start: Float64Array
	/** How many of each block's items aren't measured. */
	#open: Int32Array
	/** Of the measured items, by estimate: their heights' sum and how many. */
	#sums = new Map<number, [sum: number, count: number]>()

	/** `est` is each item's estimate; `heights` the measured ones by key, some of items not listed. Both `heights` and `settled` stay the caller's. */
	constructor(est: Float64Array, key: (i: number) => string, find: (key: string) => number, heights: ReadonlyMap<string, number>, settled: Settled, above: Above | null) {
		this.n = est.length
		this.#est = est
		this.#same = est.every((e) => e === est[0])
		this.#key = key
		this.#find = find
		this.#heights = heights
		this.#settled = settled
		this.#at = new Float64Array(this.n)
		this.#size = new Float64Array(Math.ceil(this.n / SIZE))
		this.#start = new Float64Array(this.#size.length + 1)
		this.#open = Int32Array.from(this.#size, (_, k) => Math.min(SIZE, this.n - (k << BITS)))
		// Far fewer items are measured than listed in a long list: look each measured one up.
		if (heights.size < this.n) {
			for (const [k, m] of heights) {
				const i = find(k)
				if (i >= 0) this.#count(i, m, 1)
			}
		} else
			for (let i = 0; i < this.n; i++) {
				const m = heights.get(key(i))
				if (m !== undefined) this.#count(i, m, 1)
			}
		this.#settle()
		this.#above = above && { index: this.#cut(above.index), avg: above.avg }
		this.#all()
	}

	/** Takes in new heights (`changed`: each key's height before, undefined for a first one) and what's held `above`. */
	update(changed: ReadonlyMap<string, number | undefined>, above: Above | null) {
		const blocks = new Set<number>()
		for (const [k, was] of changed) {
			const i = this.#find(k)
			if (i < 0) continue
			const m = this.#heights.get(k)!
			this.#count(i, was === undefined ? m : m - was, was === undefined ? 1 : 0)
			blocks.add(i >> BITS)
		}
		const before = this.#above
		this.#above = above && { index: this.#cut(above.index), avg: above.avg }
		if (this.#settle()) return this.#all()
		const [a, b] = [this.#odd(before), this.#odd(this.#above)]
		const ends = [a?.index ?? 0, b?.index ?? 0]
		// Held by the same averages, only the items the end moved past count otherwise; else every item above either.
		const same = a?.avg === b?.avg
		if (!same || ends[0] !== ends[1]) for (let k = same ? Math.min(...ends) >> BITS : 0; k <= Math.max(...ends) >> BITS && k < this.#size.length; k++) blocks.add(k)
		if (!blocks.size) return
		let first = Infinity
		for (const k of blocks) {
			this.#add(k)
			first = Math.min(first, k)
		}
		this.#total(first)
	}

	/** Where item i starts; the whole height at n. */
	off = (i: number): number => (i === this.n ? this.#start[this.#start.length - 1] : this.#start[i >> BITS] + this.#at[i])

	/** The first index whose offset is past `y`, n + 1 when none is. */
	find = (y: number): number => {
		const start = this.#start
		let lo = 0
		let hi = start.length
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (start[mid] <= y) lo = mid + 1
			else hi = mid
		}
		if (!lo) return 0
		if (lo === start.length) return this.n + 1
		// In the block before the first that starts past y, or that one's first item.
		const from = start[lo - 1]
		hi = Math.min(this.n, lo << BITS)
		lo = (lo - 1) << BITS
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (from + this.#at[mid] <= y) lo = mid + 1
			else hi = mid
		}
		return lo
	}

	#count(i: number, sum: number, count: number) {
		const e = this.#est[i]
		const s = this.#sums.get(e)
		if (s) (s[0] += sum), (s[1] += count)
		else this.#sums.set(e, [sum, count])
		this.#open[i >> BITS] -= count
	}

	/** Where the items held at `index` stop counting as those above it do (Above). */
	#cut(index: number) {
		const measured = (i: number) => this.#heights.has(this.#key(i))
		if (index < this.n && !measured(index)) return index
		// The last item above that isn't measured, passing the blocks with none.
		let i = index - 1
		while (i >= 0 && (!this.#open[i >> BITS] || measured(i))) i = this.#open[i >> BITS] ? i - 1 : ((i >> BITS) << BITS) - 1
		if (i < 0) return index
		const e = this.#est[i]
		if (this.#same) return this.n
		for (i = index; i < this.n; i++) {
			if (!this.#open[i >> BITS]) i |= SIZE - 1
			else if (this.#est[i] !== e && !measured(i)) return i
		}
		return this.n
	}

	/** Settles again when twice as many are drawn, or when far fewer are (another list). Whether any moved. */
	#settle() {
		let moved = false
		for (const [e, [sum, count]] of this.#sums) {
			const was = this.#settled.get(e)
			if (was && count < was.count * 2 && count * 2 >= was.count) continue
			this.#settled.set(e, { avg: sum / count, count })
			moved = true
		}
		return moved
	}

	/** `above`, if anything above it counts otherwise than below. */
	#odd(above: Above | null): Above | null {
		if (!above) return null
		for (const [e, avg] of above.avg) if (avg !== (this.#settled.get(e)?.avg ?? e)) return above
		return null
	}

	/** An unmeasured item's height. */
	#guess(e: number, above: boolean) {
		return (above ? this.#above!.avg.get(e) : undefined) ?? this.#settled.get(e)?.avg ?? e
	}

	/** Adds one block up again. */
	#add(k: number) {
		const split = this.#above?.index ?? 0
		const end = Math.min(this.n, (k + 1) << BITS)
		let y = 0
		for (let i = k << BITS; i < end; i++) {
			this.#at[i] = y
			y += this.#heights.get(this.#key(i)) ?? this.#guess(this.#est[i], i < split)
		}
		this.#size[k] = y
	}

	/** Moves the blocks from `first` on to where those before them end. */
	#total(first: number) {
		for (let k = first; k < this.#size.length; k++) this.#start[k + 1] = this.#start[k] + this.#size[k]
	}

	/** Adds every block up again. */
	#all() {
		const h = new Float64Array(this.n).fill(-1)
		if (this.#heights.size < this.n) {
			for (const [k, m] of this.#heights) {
				const i = this.#find(k)
				if (i >= 0) h[i] = m
			}
		} else for (let i = 0; i < this.n; i++) h[i] = this.#heights.get(this.#key(i)) ?? -1
		const split = this.#above?.index ?? 0
		// Estimates repeat (a row's, a group header's): look the last one's height up once.
		let last = NaN
		let guess = 0
		let y = 0
		for (let i = 0; i < this.n; i++) {
			if (i % SIZE === 0) y = 0
			if (i === split) last = NaN
			this.#at[i] = y
			if (h[i] >= 0) y += h[i]
			else {
				const e = this.#est[i]
				if (e !== last) (last = e), (guess = this.#guess(e, i < split))
				y += guess
			}
			this.#size[i >> BITS] = y
		}
		this.#total(0)
	}
}
