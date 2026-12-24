/**
 * Where each item of a long list starts, kept as rows are measured: the heights are added up in
 * blocks, so a row measured on a scroll costs its block and the blocks after it, not the list. A
 * block of items that all count as one height is that height times how many, with nothing kept
 * for each, so a list that says its heights (`estimates`) is laid out without a pass over it.
 */

/** Items to a block, as a power of two: a list of n costs n / 256 sums past the block. */
const BITS = 8
const SIZE = 1 << BITS

/** What each item counts as until it's measured. */
export type Estimates = {
	n: number
	of(i: number): number
	/** The first item after i that counts as another height, n when none does. */
	next(i: number): number
}

/** Estimates from a list of them, one an item. */
export function listed(est: Float64Array): Estimates {
	const n = est.length
	// Where each run of the same estimate ends, worked out once, from the end.
	let runs: Int32Array | null = null
	return {
		n,
		of: (i) => est[i],
		next(i) {
			if (!runs) {
				runs = new Int32Array(n)
				for (let j = n - 1; j >= 0; j--) runs[j] = j + 1 < n && est[j + 1] === est[j] ? runs[j + 1] : j + 1
			}
			return runs[i]
		},
	}
}

/** Estimates of a list whose items all count as `each` but a few, given as [index, height] in index order. */
export function mostly(n: number, each: number, odd: readonly (readonly [index: number, height: number])[] = []): Estimates {
	/** The first of `odd` at i or after. */
	const from = (i: number) => {
		let lo = 0
		let hi = odd.length
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (odd[mid][0] < i) lo = mid + 1
			else hi = mid
		}
		return lo
	}
	const of = (i: number) => {
		const k = from(i)
		return k < odd.length && odd[k][0] === i ? odd[k][1] : each
	}
	return {
		n,
		of,
		next(i) {
			const e = of(i)
			let k = from(i + 1)
			if (e === each) {
				while (k < odd.length && odd[k][1] === e) k++
				return k < odd.length ? Math.min(odd[k][0], n) : n
			}
			let at = i + 1
			while (at < n && k < odd.length && odd[k][0] === at && odd[k][1] === e) at++, k++
			return at
		},
	}
}

/** The height the undrawn items of each estimate count as, and how many drawn ones it's from. */
export type Settled = Map<number, { avg: number; count: number }>
/**
 * The items above `index` that aren't measured count as `avg` says, by estimate, and not as
 * `Settled` does. With item `index` measured, so do those after it, up to one of another estimate.
 */
export type Above = { index: number; avg: ReadonlyMap<number, number> }

export class RowOffsets {
	readonly n: number
	#est: Estimates
	#find: (key: string) => number
	#heights: ReadonlyMap<string, number>
	#settled: Settled
	/** What's held, `index` moved on to the first item that counts as settled. */
	#above: Above | null = null
	/** Each block's height, and each block's start in the list (the whole height last). */
	#size: Float64Array
	#start: Float64Array
	/** Each item's start in its block; for a block of one height, that height. */
	#at: (Float64Array | number)[]
	/** The measured heights of a block that has any, -1 for the items that aren't. */
	#tall = new Map<number, Float64Array>()
	/** How many of each block's items aren't measured. */
	#open: Int32Array
	/** Of the measured items, by estimate: their heights' sum and how many. */
	#sums = new Map<number, [sum: number, count: number]>()

	/** `heights` are the measured ones by key, some of items not listed. Both `heights` and `settled` stay the caller's. */
	constructor(est: Estimates, key: (i: number) => string, find: (key: string) => number, heights: ReadonlyMap<string, number>, settled: Settled, above: Above | null) {
		this.n = est.n
		this.#est = est
		this.#find = find
		this.#heights = heights
		this.#settled = settled
		this.#size = new Float64Array(Math.ceil(this.n / SIZE))
		this.#start = new Float64Array(this.#size.length + 1)
		this.#at = new Array<Float64Array | number>(this.#size.length).fill(0)
		this.#open = Int32Array.from(this.#size, (_, k) => Math.min(SIZE, this.n - (k << BITS)))
		// Far fewer items are measured than listed in a long list: look each measured one up.
		if (heights.size < this.n) {
			for (const [k, m] of heights) {
				const i = find(k)
				if (i >= 0) this.#take(i, m)
			}
		} else
			for (let i = 0; i < this.n; i++) {
				const m = heights.get(key(i))
				if (m !== undefined) this.#take(i, m)
			}
		this.#settle()
		this.#above = above && { index: this.#cut(above.index), avg: above.avg }
		this.#all()
	}

	/** Takes in new heights (`changed`: the keys measured) and what's held `above`. */
	update(changed: Iterable<string>, above: Above | null) {
		const blocks = new Set<number>()
		for (const k of changed) {
			const i = this.#find(k)
			if (i < 0) continue
			this.#take(i, this.#heights.get(k)!)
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

	/** Where item i starts; the whole height at n, NaN past it. */
	off = (i: number): number => (i < this.n ? this.#start[i >> BITS] + this.#in(i) : i === this.n ? this.#start[this.#start.length - 1] : NaN)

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
			if (from + this.#in(mid) <= y) lo = mid + 1
			else hi = mid
		}
		return lo
	}

	/** Where item i starts in its block. */
	#in(i: number) {
		const at = this.#at[i >> BITS]
		return typeof at === 'number' ? (i & (SIZE - 1)) * at : at[i & (SIZE - 1)]
	}

	#measured(i: number) {
		const tall = this.#tall.get(i >> BITS)
		return !!tall && tall[i & (SIZE - 1)] >= 0
	}

	/** Item i's height as measured. */
	#take(i: number, h: number) {
		const k = i >> BITS
		let tall = this.#tall.get(k)
		if (!tall) this.#tall.set(k, (tall = new Float64Array(SIZE).fill(-1)))
		const was = tall[i & (SIZE - 1)]
		tall[i & (SIZE - 1)] = h
		const e = this.#est.of(i)
		let s = this.#sums.get(e)
		if (!s) this.#sums.set(e, (s = [0, 0]))
		if (was >= 0) s[0] += h - was
		else (s[0] += h), s[1]++, this.#open[k]--
	}

	/** Where the items held at `index` stop counting as those above it do (Above). */
	#cut(index: number) {
		if (index < this.n && !this.#measured(index)) return index
		// The last item above that isn't measured, passing the blocks with none.
		let i = index - 1
		while (i >= 0 && (!this.#open[i >> BITS] || this.#measured(i))) i = this.#open[i >> BITS] ? i - 1 : ((i >> BITS) << BITS) - 1
		if (i < 0) return index
		const e = this.#est.of(i)
		for (i = index; i < this.n; ) {
			if (!this.#open[i >> BITS]) i = (i | (SIZE - 1)) + 1
			else if (this.#est.of(i) === e) i = this.#est.next(i)
			else if (this.#measured(i)) i++
			else return i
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
		const from = k << BITS
		const end = Math.min(this.n, from + SIZE)
		const tall = this.#tall.get(k)
		if (!tall && (split <= from || split >= end) && this.#est.next(from) >= end) {
			const h = this.#guess(this.#est.of(from), from < split)
			this.#at[k] = h
			this.#size[k] = (end - from) * h
			return
		}
		const was = this.#at[k]
		const at = typeof was === 'number' ? new Float64Array(end - from) : was
		let y = 0
		// Items next to each other mostly count the same: look their height up once.
		let until = from
		let guess = 0
		for (let i = from; i < end; i++) {
			if (i >= until || i === split) {
				guess = this.#guess(this.#est.of(i), i < split)
				until = this.#est.next(i)
			}
			at[i - from] = y
			const m = tall ? tall[i - from] : -1
			y += m >= 0 ? m : guess
		}
		this.#at[k] = at
		this.#size[k] = y
	}

	/** Moves the blocks from `first` on to where those before them end. */
	#total(first: number) {
		for (let k = first; k < this.#size.length; k++) this.#start[k + 1] = this.#start[k] + this.#size[k]
	}

	/** Adds every block up again. */
	#all() {
		for (let k = 0; k < this.#size.length; k++) this.#add(k)
		this.#total(0)
	}
}
