/**
 * What changed between two versions of an array of a source's rows (their ids, a column): the rows
 * taken out, by their places before, and those put in, by their places after. The rest are in both,
 * in the same order. A value written is its row taken out and put back in the same place.
 *
 * A source says it as it makes the new array (`changed`), and what's kept for the old one (each id's
 * place, a column's distinct values, a view's rows in order) is carried to the new one at the cost of
 * the rows that changed, where it would be worked out again for every row. Inside the package only.
 */
export type Change = { gone: readonly number[]; came: readonly number[] }

const NONE: Change = { gone: [], came: [] }
const size = (c: Change) => c.gone.length + c.came.length

/**
 * An array's place in a line of versions. It holds the one before it, not the arrays, so what changed
 * since a version can be told after its array has gone.
 */
export class Version {
	from: Version | null = null
	change: Change = NONE
	constructor(readonly length: number) {}
}
/** A list of rows, or of their places. */
type List = readonly unknown[] | Int32Array
const versions = new WeakMap<List, Version>()
/** How many versions back a change is told: past this, what was kept is worked out again. */
const STEPS = 32
/** More changed rows than one in this many: working it out again costs about as much. */
const FEW = 4

/** An array's version, made when it has none. Only for an array nothing changes in place. */
export function versionOf(list: List): Version {
	let v = versions.get(list)
	if (!v) versions.set(list, (v = new Version(list.length)))
	return v
}
/** An array's version when a source said it has one: nothing changes the array in place. */
export const steadyVersion = (list: List): Version | undefined => versions.get(list)

/** Says a list has nothing to do with the ones before it: nothing kept for those goes on from here. */
export const startsOver = (list: List): void => void versions.set(list, new Version(list.length))

/** Says how `after` was made from `before`. Returns `after`, neither of which may change in place from then on. */
export function changed<T extends List>(before: T, after: T, change: Change | null): T {
	if (after === before) return after
	const v = new Version(after.length)
	versions.set(after, v)
	const most = Math.max(64, after.length / FEW)
	if (!change || size(change) > most) return after
	v.from = versionOf(before)
	v.change = change
	// The line ends where telling what changed would cost as much as working it out again.
	let n = 0
	let steps = 0
	for (let at: Version | null = v; at?.from; at = at.from) if (++steps > STEPS || (n += size(at.change)) > most) at.from = null
	return after
}

/** Says that `copy` holds what `of` does, in a list of its own: the same version. Returns `copy`. */
export function copied<T extends List>(copy: T, of: T): T {
	const v = versions.get(of)
	if (v) versions.set(copy, v)
	return copy
}

/** What changed from one version to another made from it; null when that isn't known. */
export function changeSince(before: Version, after: Version): Change | null {
	if (before === after) return NONE
	const line: Version[] = []
	let v: Version | null = after
	for (; v && v !== before; v = v.from) line.push(v)
	if (!v) return null
	let out = line[line.length - 1].change
	for (let k = line.length - 2; k >= 0; k--) out = both(out, line[k].change)
	return out
}

/** The places `at` (in order) of rows neither taken out nor put in, on the other side of a change. */
function across(at: readonly number[], out: readonly number[], into: readonly number[]): number[] {
	let o = 0
	let i = 0
	return at.map((p) => {
		while (o < out.length && out[o] < p) o++
		const kept = p - o
		while (i < into.length && into[i] - i <= kept) i++
		return kept + i
	})
}
/** Two lists of places in order, as one, each place once. */
export function union(a: readonly number[], b: readonly number[]): readonly number[] {
	if (!a.length) return b
	if (!b.length) return a
	const out: number[] = []
	for (let i = 0, j = 0; i < a.length || j < b.length; ) {
		const x = i < a.length ? a[i] : Infinity
		const y = j < b.length ? b[j] : Infinity
		out.push(Math.min(x, y))
		if (x <= y) i++
		if (y <= x) j++
	}
	return out
}
/** The places of `a` that aren't in `b` (both in order). */
function without(a: readonly number[], b: readonly number[]): readonly number[] {
	if (!a.length || !b.length) return a
	let j = 0
	return a.filter((p) => {
		while (j < b.length && b[j] < p) j++
		return b[j] !== p
	})
}
/** One change after another, as one. */
export function both(a: Change, b: Change): Change {
	if (a === NONE) return b
	if (b === NONE) return a
	return {
		gone: union(a.gone, across(without(b.gone, a.came), a.came, a.gone)),
		came: union(b.came, across(without(a.came, b.gone), b.gone, b.came)),
	}
}

/** Whether every row changed stayed where it was: only values were written. */
export function inPlace(c: Change): boolean {
	if (c.gone.length !== c.came.length) return false
	for (let k = 0; k < c.gone.length; k++) if (c.gone[k] !== c.came[k]) return false
	return true
}

/** Calls `each(from, to, n)` for each run of rows the change left in order, `n` of them. */
export function runs(c: Change, before: number, after: number, each: (from: number, to: number, n: number) => void): void {
	let g = 0
	let k = 0
	for (let r = 0, w = 0; r < before || w < after; ) {
		while (g < c.gone.length && c.gone[g] === r) g++, r++
		while (k < c.came.length && c.came[k] === w) k++, w++
		const n = Math.min((g < c.gone.length ? c.gone[g] : before) - r, (k < c.came.length ? c.came[k] : after) - w)
		if (n <= 0) {
			if (r >= before && w >= after) return
			if (c.gone[g] === r || c.came[k] === w) continue
			throw new Error('A change that does not fit its arrays')
		}
		each(r, w, n)
		r += n
		w += n
	}
}

/** Numbers kept a row each, after a change: those of the rows still there, and `of(i)` for the row put in at `i`. */
export function carryInts(was: Int32Array, c: Change, length: number, of: (i: number) => number): Int32Array<ArrayBuffer> {
	const out = new Int32Array(length)
	runs(c, was.length, length, (from, to, n) => {
		if (n < 32) for (let k = 0; k < n; k++) out[to + k] = was[from + k]
		else out.set(was.subarray(from, from + n), to)
	})
	for (const i of c.came) out[i] = of(i)
	return out
}
/** Small numbers kept a row each, after a change (as carryInts): 0 for the rows put in. */
export function carryBytes(was: Uint8Array, c: Change, length: number): Uint8Array {
	const out = new Uint8Array(length)
	runs(c, was.length, length, (from, to, n) => out.set(was.subarray(from, from + n), to))
	return out
}
/** Any list kept a row each, after a change (as carryInts). */
export function carryList<T>(was: readonly T[], c: Change, length: number, of: (i: number) => T): T[] {
	if (inPlace(c)) {
		const out = was.slice()
		for (const i of c.came) out[i] = of(i)
		return out
	}
	// A few changes: whole runs copied at once cost far less than an item at a time.
	if (c.gone.length + c.came.length <= 8) {
		const out = was.slice()
		for (let k = c.gone.length - 1; k >= 0; k--) out.splice(c.gone[k], 1)
		for (const i of c.came) out.splice(i, 0, of(i))
		return out
	}
	const out = new Array<T>(length)
	runs(c, was.length, length, (from, to, n) => {
		for (let k = 0; k < n; k++) out[to + k] = was[from + k]
	})
	for (const i of c.came) out[i] = of(i)
	return out
}
/** Each place before a change, to its place after it: -1 for a row taken out. */
export function placesAfter(c: Change, before: number, after: number): Int32Array {
	const out = new Int32Array(before).fill(-1)
	runs(c, before, after, (from, to, n) => {
		for (let k = 0; k < n; k++) out[from + k] = to + k
	})
	return out
}

/**
 * What changed between two lists, found by walking both: `same` says two items stand for one row.
 * Null when they differ too much to be worth carrying anything over (a new order, other data).
 */
export function changeBetween<T>(before: readonly T[], after: readonly T[], same: (a: T, b: T) => boolean): Change | null {
	const n = before.length
	const m = after.length
	const gone: number[] = []
	const came: number[] = []
	const most = Math.max(64, m / FEW)
	// How far ahead it may look in all, so two lists with little in common cost a few passes, not n × n.
	let looks = 1024 + n + m
	let i = 0
	let j = 0
	while (i < n && j < m) {
		if (before[i] === after[j] || same(before[i], after[j])) {
			i++
			j++
			continue
		}
		// The nearest place the two meet again: rows taken out, put in, or others in their place.
		let d = 1
		let out = 0
		let into = 0
		for (; !out && !into; d++) {
			if (--looks < 0) return null
			const a = i + d < n
			const b = j + d < m
			if (!a && !b) (out = n - i), (into = m - j)
			else if (a && same(before[i + d], after[j])) out = d
			else if (b && same(before[i], after[j + d])) into = d
			else if (a && b && same(before[i + d], after[j + d])) (out = d), (into = d)
		}
		for (let k = 0; k < out; k++) gone.push(i++)
		for (let k = 0; k < into; k++) came.push(j++)
		if (gone.length + came.length > most) return null
	}
	if (n - i + (m - j) + gone.length + came.length > most) return null
	for (; i < n; i++) gone.push(i)
	for (; j < m; j++) came.push(j)
	return { gone, came }
}
