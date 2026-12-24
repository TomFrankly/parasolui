/**
 * A view's rows as last worked out (which of the source's show, and in what order), kept so asking
 * again costs what changed since: nothing for the same view of the same rows, and for a value
 * written or a row added, removed or moved, that row's own tests and its place among the others.
 * Only over a source that says how its arrays were made from one another (core/changes).
 */
import type { DataSource } from './model'
import { columnGoneBy, idsOf } from './columns'
import { carryBytes, carryInts, carryList, changed, changeSince, inPlace, runs, steadyVersion, union, type Change, type Version } from './changes'

/** How far a row got: let in by the view's scope, by its This Page rules, hidden by hand, there before the filters, and shown. */
export const SCOPE = 1
export const OWN = 2
export const HIDDEN = 4
export const VIEW = 8
export const SHOWN = 16
const ALL = SCOPE | OWN | VIEW | SHOWN

/** How many rows got as far as each (SHOWN's are the rows themselves). */
export type Counts = { scope: number; own: number; hidden: number; view: number }

export type Kept = {
	/** What was asked: which rows show (scope, hidden rows, filters), the sort and the search, each as text. */
	rules: string
	order: string
	q: string
	/** The settings of the fields the search read (none without one). */
	texts: readonly string[]
	/** The source's rows it was worked out from, and the columns it goes by, each with whether a row's value there was looked at. */
	ids: Version
	cols: [string, Version, boolean][]
	/** The rows that show, in order: their places in the source's rows, and their ids as last handed out (look before giving them again). */
	idx: Int32Array
	rows: string[]
	/** How far each of the source's rows got, by its place; null when nothing is left out. */
	stage: Uint8Array | null
	counts: Counts
}

/** What a view asks now: how to work out some rows, and how two compare. */
export type Asked = {
	rules: string
	order: string
	q: string
	texts: readonly string[]
	/** Tests the rows at `idx`, writes how far each got into `stage` by its place, and returns those that show, in the order given. */
	sift: (idx: Int32Array, stage: Uint8Array) => Int32Array
	/** Compares two rows by the view's sort, ties by place; NaN when the type can't say. Null without a sort. */
	compare: () => ((i: number, j: number) => number) | null
	/** Whether these looked at a row's value of a field. */
	read: (field: string) => boolean
}

/** How many arrangements a source keeps, and how many rows they may hold together for each of its own. */
const MOST = 16
const ROWS = 6
const bySource = new WeakMap<DataSource, Map<string, Kept>>()
const keyOf = (rules: string, order: string, q: string) => `${rules}\u0001${order}\u0001${q}`

const sameTexts = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Keeps an arrangement, the oldest going when there are too many. */
export function keep(source: DataSource, k: Kept): void {
	let all = bySource.get(source)
	if (!all) bySource.set(source, (all = new Map()))
	const key = keyOf(k.rules, k.order, k.q)
	all.delete(key)
	all.set(key, k)
	let held = 0
	for (const x of all.values()) held += x.idx.length
	for (const [old, x] of all) {
		if (old === key || (all.size <= MOST && held <= ROWS * k.ids.length + 1024)) break
		all.delete(old)
		held -= x.idx.length
	}
}

/** The arrangement kept for what's asked, brought up to date; undefined when there's none, or too much changed. */
export function kept(source: DataSource, asked: Asked): Kept | undefined {
	const all = bySource.get(source)
	const key = keyOf(asked.rules, asked.order, asked.q)
	const was = all?.get(key)
	if (!was) return undefined
	const now = sameTexts(was.texts, asked.texts) ? upToDate(source, was, asked) : null
	if (now) keep(source, now)
	else all!.delete(key)
	return now ?? undefined
}

/**
 * Of the arrangements up to date and in the order asked for (or, for `order` null, in any), the one
 * with the fewest rows that holds every row asked for: one with the same rules and a search the new
 * one holds ("jap", then "japa": the fields that could hold the longer are among the shorter's), or
 * one that leaves nothing out.
 */
export function wider(source: DataSource, asked: { rules: string; order: string | null; q: string; texts: readonly string[] }): Kept | undefined {
	let best: Kept | undefined
	for (const k of bySource.get(source)?.values() ?? []) {
		if (asked.order !== null ? k.order !== asked.order : !k.stage) continue
		if (k.stage && (k.rules !== asked.rules || (k.q !== '' && (!asked.q.includes(k.q) || !asked.texts.every((t) => k.texts.includes(t)))))) continue
		if ((!best || k.idx.length < best.idx.length) && current(source, k)) best = k
	}
	return best
}
/** Whether nothing an arrangement read has changed. */
const current = (source: DataSource, k: Kept) => steadyVersion(source.rows) === k.ids && k.cols.every(([f, v, read]) => steadyVersion(columnGoneBy(source, f, read)) === v)

/** What changed in the rows and the columns an arrangement read since it was made; null when that isn't known. */
function since(source: DataSource, k: Kept): { change: Change; ids: Version; cols: Kept['cols'] } | null {
	const ids = steadyVersion(source.rows)
	let change = ids ? changeSince(k.ids, ids) : null
	if (!ids || !change) return null
	const cols: Kept['cols'] = []
	for (const [f, before, read] of k.cols) {
		const after = steadyVersion(read ? source.column!(f) : columnGoneBy(source, f, false))
		const c = after && changeSince(before, after)
		if (!after || !c) return null
		cols.push([f, after, read])
		change = { gone: union(change.gone, c.gone), came: union(change.came, c.came) }
	}
	// The rows that stayed are the same ones on both sides, or something was told wrong.
	if (k.ids.length - change.gone.length !== ids.length - change.came.length) return null
	return { change, ids, cols }
}

/** Where the rows at places `gone` are in `idx`, in order: those that show. */
function whereIn(idx: Int32Array, gone: readonly number[], before: number): number[] {
	if (gone.length <= 4) return gone.map((i) => idx.indexOf(i)).filter((k) => k >= 0).sort((a, b) => a - b)
	const out: number[] = []
	const is = new Uint8Array(before)
	for (const i of gone) is[i] = 1
	for (let k = 0; k < idx.length; k++) if (is[idx[k]]) out.push(k)
	return out
}

/** Past this share of the rows changed, sorting them all again costs about as much. */
const FEW = 16

/** An arrangement with what changed since worked in: `k` itself when nothing has. */
function upToDate(source: DataSource, k: Kept, asked: Asked): Kept | null {
	const s = since(source, k)
	if (!s) return null
	const { change, ids, cols } = s
	if (!change.gone.length && !change.came.length) return ids === k.ids && cols.every(([, v], i) => v === k.cols[i][1]) ? k : { ...k, ids, cols }
	const n = ids.length
	if (change.came.length > Math.max(64, n / FEW)) return null
	// How far each changed row got before and gets now.
	const stage = k.stage && carryBytes(k.stage, change, n)
	const came = Int32Array.from(change.came)
	const passed = stage ? asked.sift(came, stage) : came
	const counts = { ...k.counts }
	const tally = (at: readonly number[], list: Uint8Array | null, by: number) => {
		for (const i of at) {
			const got = list ? list[i] : ALL
			if (got & SCOPE) counts.scope += by
			if (got & OWN) counts.own += by
			if (got & HIDDEN) counts.hidden += by
			if (got & VIEW) counts.view += by
		}
	}
	tally(change.gone, k.stage, -1)
	tally(change.came, stage, 1)

	const moved = !inPlace(change) && shifts(change, k.ids.length, n)
	const to = moved ? placesOf(change, k.ids.length, n) : null
	const out = whereIn(k.idx, change.gone, k.ids.length)
	let compare: ((i: number, j: number) => number) | null = null
	let unsure = false
	const order = (i: number, j: number) => {
		const c = (compare ??= asked.compare() ?? ((i, j) => i - j))(i, j)
		if (c !== c) unsure = true
		return c
	}
	const add = Array.from(passed).sort(order)
	// Each new row's place among those that stayed, then in the whole.
	const stayed = k.idx.length - out.length
	const at = (p: number) => {
		for (const o of out) {
			if (o > p) break
			p++
		}
		return to ? to[k.idx[p]] : k.idx[p]
	}
	const rest = out.length > 16 ? without(k.idx, out, to) : null
	const into: number[] = []
	let lo = 0
	for (const i of add) {
		let hi = stayed
		// A row that goes out and in is most often where it was: between the same two.
		if (add.length === 1 && out.length === 1 && (!out[0] || order(at(out[0] - 1), i) < 0) && (out[0] === stayed || order(at(out[0]), i) > 0)) lo = hi = out[0]
		while (lo < hi) {
			const mid = (lo + hi) >> 1
			if (order(rest ? rest[mid] : at(mid), i) < 0) lo = mid + 1
			else hi = mid
		}
		into.push(lo + into.length)
	}
	// Values the type can't put in order: every row is sorted again, as they first show in the column.
	if (unsure) return null
	const rows = idsOf(source)
	const c: Change = { gone: out, came: into }
	const still = inPlace(c)
	const sameRows = still && out.every((p, m) => k.rows[p] === rows[add[m]])
	let idx = k.idx
	if (to || !still || out.some((p, m) => k.idx[p] !== add[m])) {
		let m = 0
		idx = carryInts(k.idx, c, stayed + add.length, () => -1)
		if (to) for (let p = 0; p < idx.length; p++) if (idx[p] >= 0) idx[p] = to[idx[p]]
		for (const p of into) idx[p] = add[m++]
		changed(k.idx, idx, c)
	}
	let m = 0
	// The view's list says how it was made too, for what goes by it (the selection).
	const list = sameRows || k.rows.length !== k.idx.length ? k.rows : changed(k.rows, carryList(k.rows, c, stayed + add.length, () => rows[add[m++]]), c)
	return { ...k, ids, cols: cols.map(([f, v, read]) => [f, v, read || asked.read(f)]), idx, rows: list, stage, counts }
}
/** Whether any row that stayed has another place after a change. */
function shifts(c: Change, before: number, after: number): boolean {
	let any = false
	runs(c, before, after, (from, to) => void (any ||= from !== to))
	return any
}
function placesOf(c: Change, before: number, after: number): Int32Array {
	const out = new Int32Array(before)
	runs(c, before, after, (from, to, n) => {
		for (let k = 0; k < n; k++) out[from + k] = to + k
	})
	return out
}
function without(idx: Int32Array, out: readonly number[], to: Int32Array | null): Int32Array {
	const rest = carryInts(idx, { gone: out, came: [] }, idx.length - out.length, () => -1)
	if (to) for (let p = 0; p < rest.length; p++) rest[p] = to[rest[p]]
	return rest
}
