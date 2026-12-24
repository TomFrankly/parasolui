/**
 * What a save of persistSource leaves alone: which rows changed places or were replaced since the
 * last one (raw rows are replaced, never changed), and what's in localStorage put together
 * again from the text already there and the rows and pages that changed. The text is the one
 * `JSON.stringify` gives for the whole.
 */
import { sameValue, setOwn } from '@parasolui/ui/merge-values'
import type { MemoryRow } from './memory.svelte'
import type { SavedSource } from './saved-source'

export type Moves = {
	/** Each row's place before, or -1 for a new one. Null: they're all where they were. */
	from: number[] | null
	/** The places of the rows that are new, or another object than before, in order. */
	changed: number[]
	/** The rows that are gone, by where they were, in order. */
	gone: number[]
}

/** What became of the rows `was` (no id twice) in `now`, or null when an id is in `now` twice among those that moved. */
export function movesOf(was: readonly MemoryRow[], now: readonly MemoryRow[]): Moves | null {
	const least = Math.min(was.length, now.length)
	const changed: number[] = []
	let start = 0
	for (; start < least && (was[start] === now[start] || was[start].id === now[start].id); start++) if (was[start] !== now[start]) changed.push(start)
	if (start === was.length && start === now.length) return { from: null, changed, gone: [] }
	let [end, to] = [was.length, now.length]
	const after: number[] = []
	for (; end > start && to > start && (was[end - 1] === now[to - 1] || was[end - 1].id === now[to - 1].id); end--, to--) if (was[end - 1] !== now[to - 1]) after.push(to - 1)
	const places = new Map<string, number>()
	for (let i = start; i < end; i++) places.set(was[i].id, i)
	const from = Array.from(now, (_, i) => (i < start ? i : i - to + end))
	const seen = new Set<string>()
	for (let i = start; i < to; i++) {
		const { id } = now[i]
		if (seen.has(id)) return null
		seen.add(id)
		const p = places.get(id) ?? -1
		places.delete(id)
		from[i] = p
		if (p < 0 || was[p] !== now[i]) changed.push(i)
	}
	return { from, changed: [...changed, ...after.reverse()], gone: [...places.values()] }
}

/** What one save has that the one before hadn't: `rows` new or replaced, by place, each row's place before (`Moves.from`), the `pages` (undefined: none now), and the fields and trash where they changed. */
export type Part = { rows: Iterable<[number, MemoryRow]>; from: readonly number[] | null; pages: Iterable<[string, unknown]>; fields?: SavedSource['fields']; trash?: SavedSource['trash'] }
/** Puts a part into `of`, whose lists it changes. */
export function putPart(of: SavedSource, { rows, from, pages, fields, trash }: Part): SavedSource {
	const fresh = new Map(rows)
	if (from) of.rows = from.map((p, i) => fresh.get(i) ?? of.rows[p])
	else for (const [i, r] of fresh) of.rows[i] = r
	for (const [id, doc] of pages) {
		if (doc === undefined) delete of.bodies![id]
		else setOwn(of.bodies!, id, doc)
	}
	if (fields) of.fields = fields
	if (trash) of.trash = trash
	return of
}

/** A list in a text, its items one comma apart: where it starts and ends, and how long each item is. */
type List = { start: number; end: number; lengths: number[] }
/** The list with the items of `fresh` (by place) in place of theirs. With `from`, the rest are the items at those places before. */
function listAgain(text: string, list: List, from: readonly number[] | null, fresh: ReadonlyMap<number, string>): { text: string; lengths: number[] } {
	if (!from) {
		const lengths = list.lengths.slice()
		const out: string[] = []
		let [i, at, kept] = [0, list.start, list.start]
		for (const place of [...fresh.keys()].sort((a, b) => a - b)) {
			for (; i < place; i++) at += lengths[i] + 1
			out.push(text.slice(kept, at), fresh.get(place)!)
			kept = at + lengths[place]
			// (`at` goes on by what was there; the length kept is the new one.)
			at = kept + 1
			i = place + 1
			lengths[place] = fresh.get(place)!.length
		}
		out.push(text.slice(kept, list.end))
		return { text: out.join(''), lengths }
	}
	const starts: number[] = []
	let at = list.start
	for (const n of list.lengths) (starts.push(at), (at += n + 1))
	const out: string[] = []
	const lengths: number[] = []
	for (let i = 0; i < from.length; i++) {
		const own = fresh.get(i)
		if (own !== undefined) {
			out.push(own)
			lengths.push(own.length)
			continue
		}
		// Items that still follow each other are taken in one piece.
		const first = from[i]
		lengths.push(list.lengths[first])
		while (i + 1 < from.length && from[i + 1] === from[i] + 1 && !fresh.has(i + 1)) lengths.push(list.lengths[from[++i]])
		out.push(text.slice(starts[first], starts[from[i]] + list.lengths[from[i]]))
	}
	return { text: out.join(','), lengths }
}

/** A saved source as text, and where its rows and pages (`ids`, in order) are in it. */
export type SavedText = { text: string; rows: List; pages: List; ids: string[]; trash: string }
/** What follows the rows and pages in the text (`at`, `by`, …). */
type Rest = Record<string, unknown>

const rowText = (row: MemoryRow) => JSON.stringify(row) ?? 'null'
const pageText = (id: string, doc: unknown) => {
	const text = JSON.stringify(doc)
	return text === undefined ? undefined : `${JSON.stringify(id)}:${text}`
}
const trashText = (trash: SavedSource['trash']) => (trash?.length ? `,"trash":${JSON.stringify(trash)}` : '')
function put(v: number, rows: { text: string; lengths: number[] }, fields: SavedSource['fields'], pages: { text: string; lengths: number[] }, ids: string[], trash: string, rest: Rest): SavedText {
	const head = `{"v":${JSON.stringify(v)},"rows":[`
	const middle = `]${fields ? `,"fields":${JSON.stringify(fields)}` : ''}${ids.length ? ',"bodies":{' : ''}`
	const end = head.length + rows.text.length
	const start = end + middle.length
	return {
		text: `${head}${rows.text}${middle}${pages.text}${ids.length ? '}' : ''}${trash},${JSON.stringify(rest).slice(1)}`,
		rows: { start: head.length, end, lengths: rows.lengths },
		pages: { start, end: start + pages.text.length, lengths: pages.lengths },
		ids,
		trash,
	}
}

/** `{ v, rows, fields, bodies, trash, ...rest }` as JSON (no `bodies` or `trash` when there are none), or null for one with a page JSON has no text for. */
export function textOf(v: number, { rows, fields, bodies = {}, trash }: SavedSource, rest: Rest): SavedText | null {
	const list = (items: string[]) => ({ text: items.join(','), lengths: items.map((t) => t.length) })
	const ids = Object.keys(bodies)
	const pages = ids.map((id) => pageText(id, bodies[id]))
	if (pages.some((t) => t === undefined)) return null
	return put(v, list(rows.map(rowText)), fields, list(pages as string[]), ids, trashText(trash), rest)
}

/**
 * `was` with what changed: the rows as `movesOf` has them, the `pages` written or taken away (undefined), by id, and the
 * `trash` when that may have changed. `ids`: every page's id in order, asked for when one is new or gone. Null as `textOf` answers it.
 */
export function textAgain(was: SavedText, v: number, now: { rows: readonly MemoryRow[]; moves: Moves; fields: SavedSource['fields']; pages: ReadonlyMap<string, unknown>; ids: () => string[]; trash?: SavedSource['trash'] }, rest: Rest): SavedText | null {
	const rows = listAgain(was.text, was.rows, now.moves.from, new Map(now.moves.changed.map((i) => [i, rowText(now.rows[i])])))
	let { ids } = was
	let from: number[] | null = null
	let pages = { text: was.text.slice(was.pages.start, was.pages.end), lengths: was.pages.lengths }
	if (now.pages.size) {
		const places = new Map<string, number>()
		ids.forEach((id, i) => now.pages.has(id) && places.set(id, i))
		if ([...now.pages].some(([id, doc]) => places.has(id) === (doc === undefined))) {
			const before = new Map(ids.map((id, i) => [id, i]))
			// (In the order an object of them has: ids that are numbers first.)
			ids = Object.keys(Object.fromEntries(now.ids().map((id) => [id, 0])))
			from = ids.map((id) => before.get(id) ?? -1)
			places.clear()
			ids.forEach((id, i) => now.pages.has(id) && places.set(id, i))
			// A page nothing said was new.
			if (from.some((p, i) => p < 0 && !now.pages.has(ids[i]))) return null
		}
		const fresh = new Map<number, string>()
		for (const [id, i] of places) {
			const text = pageText(id, now.pages.get(id))
			if (text === undefined) return null
			fresh.set(i, text)
		}
		pages = listAgain(was.text, was.pages, from, fresh)
	}
	return put(v, rows, now.fields, pages, ids, now.trash ? trashText(now.trash) : was.trash, rest)
}

/** Whether the row that was item `i` of a text isn't as it is there. */
export function rowDiffers({ text, rows }: SavedText, i: number, row: MemoryRow): boolean {
	let at = rows.start
	for (let k = 0; k < i; k++) at += rows.lengths[k] + 1
	return text.slice(at, at + rows.lengths[i]) !== rowText(row)
}
/** Something that isn't as it was saved: a row with the values that differ, its page, or the trash. `was`: the held row `at` changed itself, and this is it as the text has it. */
export type InPlace = { row: string; fields: string[]; at?: number; was?: MemoryRow; body?: boolean } | 'trash'
const differing = (a: MemoryRow, b: MemoryRow): string[] =>
	[...new Set([...Object.keys(a.values), ...Object.keys(b.values)])].filter((f) => Object.hasOwn(a.values, f) !== Object.hasOwn(b.values, f) || !sameValue(a.values[f], b.values[f]))
type Plain = Pick<SavedSource, 'rows' | 'bodies' | 'trash'>
/**
 * Goes over everything in `now` for what isn't as it was in the last save, `of` (whose rows were `rows`) or its `text`, which has what
 * shares its objects with `now`. One row or page at each step, with what differs. What `skip` answers true for isn't looked at.
 */
export function* changedInPlace(now: Plain, { of, rows, text }: { of: Plain; rows: readonly MemoryRow[]; text?: SavedText }, skip: (id: string, page: boolean) => boolean): Generator<InPlace | undefined, void> {
	const { bodies = {}, trash = [] } = now
	let places: Map<string, number> | undefined
	const rowAt = (i: number, id: string) => (now.rows[i]?.id === id ? now.rows[i] : now.rows[(places ??= new Map(now.rows.map((r, i) => [r.id, i]))).get(id) ?? -1])
	let at = text?.rows.start ?? 0
	for (const [i, { id }] of rows.entries()) {
		const had = text?.text.slice(at, (at += text.rows.lengths[i]))
		at++
		const r = skip(id, false) ? undefined : rowAt(i, id)
		// (Beside a text, what's held is the app's own row, which another may have taken the place of since it was changed.)
		const itself = !!text && had !== rowText(rows[i])
		const here = !!r && (text ? (r === rows[i] ? itself : had !== rowText(r)) : !sameValue(r.values, of.rows[i].values))
		if (!itself && !here) yield
		else {
			const was = text ? (JSON.parse(had!) as MemoryRow) : of.rows[i]
			yield { row: id, fields: [...new Set([...(itself ? differing(was, rows[i]) : []), ...(here ? differing(was, r) : [])])], ...(itself ? { at: i, was } : {}) }
		}
	}
	const pages = of.bodies ?? {}
	const ids = text?.ids ?? Object.keys(pages)
	at = text?.pages.start ?? 0
	for (const [i, id] of ids.entries()) {
		const had = text?.text.slice(at, (at += text.pages.lengths[i]))
		at++
		const same = skip(id, true) || (Object.hasOwn(bodies, id) && (text ? had === pageText(id, bodies[id]) : sameValue(pages[id], bodies[id])))
		yield same ? undefined : { row: id, fields: [], body: true }
	}
	for (const id of Object.keys(bodies)) if (!Object.hasOwn(pages, id) && !skip(id, true)) yield { row: id, fields: [], body: true }
	if (text ? trashText(trash) !== text.trash : !sameValue(of.trash ?? [], trash)) yield 'trash'
}

/** Whether a value is the same once it's been JSON text: not where it has a NaN, a -0, an undefined, a date, … */
export function readsBack(v: unknown): boolean {
	if (v === null || typeof v === 'string' || typeof v === 'boolean') return true
	if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0)
	if (typeof v !== 'object') return false
	if (Array.isArray(v)) return v.every(readsBack)
	return Object.getPrototypeOf(v) === Object.prototype && !('toJSON' in v) && Object.values(v).every(readsBack)
}

/** How many letters two texts share at the start (or the `end`), of at most `most`. Told by whole stretches, far quicker than letter by letter. */
function shared(a: string, b: string, most: number, end = false): number {
	const same = (from: number, to: number) => (end ? a.slice(a.length - to, a.length - from) === b.slice(b.length - to, b.length - from) : a.slice(from, to) === b.slice(from, to))
	let [low, high] = [0, most]
	while (low < high) {
		const mid = (low + high + 1) >> 1
		if (same(low, mid)) low = mid
		else high = mid - 1
	}
	return low
}
/** The first item of a list that ends at `at` or after it: its place, and where it starts and ends. */
function itemAt({ start, lengths }: List, at: number) {
	let i = 0
	for (; i < lengths.length - 1 && start + lengths[i] < at; i++) start += lengths[i] + 1
	return { i, start, end: start + lengths[i] }
}
const parsed = (text: string): unknown => {
	try {
		return JSON.parse(text)
	} catch {
		return undefined
	}
}

/**
 * Another save of the same source (`now`), read by where its text differs from `was`, the text of `of`: the rows and pages that
 * changed are read, and the rest are the very ones of `of` (which must all be as they'd be read: `readsBack`). Null when anything else changed (a row or page that's new, gone or
 * moved, a property, the trash), for the whole to be read. What stands in place of some items between text
 * that's the same, and reads as as many items, can only be those items.
 */
export function readAgain(was: SavedText, of: SavedSource, now: string): { saved: SavedSource; rest: Rest; text: SavedText } | null {
	const after = ',"shipped":'
	const [oldEnd, newEnd] = [was.text.lastIndexOf(after), now.lastIndexOf(after)]
	const rest = newEnd < 0 ? undefined : (parsed(`{${now.slice(newEnd + 1)}`) as Rest | undefined)
	if (oldEnd < was.pages.end || !rest) return null
	const [a, b] = [was.text.slice(0, oldEnd), now.slice(0, newEnd)]
	const least = Math.min(a.length, b.length)
	const from = shared(a, b, least)
	const to = a.length - shared(a, b, least - from, true)
	const grew = b.length - a.length
	const saved: SavedSource = { ...of }
	const done = (rows: List, pages: List) => ({ saved, rest, text: { ...was, text: now, rows, pages } })
	if (from === a.length && !grew) return done(was.rows, was.pages)

	const moved = (list: List, by: number): List => ({ ...list, start: list.start + by, end: list.end + by })
	/** `list` with `text` in place of its items from `i` to `j`, which are `items` as text. Null when that's not how `text` is written. */
	const replaced = (list: List, i: number, j: number, text: string, items: string[]): List | null => {
		if (i === j) items = [text]
		else if (items.join(',') !== text) return null
		const lengths = list.lengths.slice()
		let end = list.end + text.length - (j - i)
		for (let k = i; k <= j; k++) {
			end -= lengths[k]
			lengths[k] = items[k - i].length
		}
		return { start: list.start, end, lengths }
	}
	const takeRows = (i: number, j: number, text: string): List | null => {
		const rows = parsed(`[${text}]`) as MemoryRow[] | undefined
		if (rows?.length !== j - i + 1 || rows.some((r, k) => r?.id !== of.rows[i + k].id || !r.values || typeof r.values !== 'object')) return null
		saved.rows = of.rows.slice()
		rows.forEach((r, k) => (saved.rows[i + k] = r))
		return replaced(was.rows, i, j, text, rows.map(rowText))
	}
	const takePages = (i: number, j: number, text: string): List | null => {
		const pages = parsed(`{${text}}`) as Record<string, unknown> | undefined
		const ids = was.ids.slice(i, j + 1)
		if (!pages || Object.keys(pages).length !== ids.length || ids.some((id) => !Object.hasOwn(pages, id) || pages[id] === null)) return null
		saved.bodies = { ...of.bodies }
		for (const id of ids) setOwn(saved.bodies, id, pages[id])
		return replaced(was.pages, i, j, text, ids.map((id) => pageText(id, pages[id])!))
	}
	const inList = (list: List, at: number) => list.lengths.length > 0 && at >= list.start && at <= list.end
	if (inList(was.rows, from) && inList(was.rows, to)) {
		const [first, last] = [itemAt(was.rows, from), itemAt(was.rows, to)]
		const rows = takeRows(first.i, last.i, b.slice(first.start, last.end + grew))
		return rows && done(rows, moved(was.pages, grew))
	}
	if (inList(was.pages, from) && inList(was.pages, to)) {
		const [first, last] = [itemAt(was.pages, from), itemAt(was.pages, to)]
		const pages = takePages(first.i, last.i, b.slice(first.start, last.end + grew))
		return pages && done(was.rows, pages)
	}
	if (!inList(was.rows, from) || !inList(was.pages, to)) return null
	// A row and a page (typing in a page changes when its row was edited): what's between them is as it was, wherever that is now.
	const [row, page] = [itemAt(was.rows, from), itemAt(was.pages, to)]
	const between = a.slice(row.end, page.start)
	const both = b.slice(row.start, page.end + grew)
	const at = both.indexOf(between.slice(0, 200))
	if (at < 0 || !both.startsWith(between, at)) return null
	const rows = takeRows(row.i, row.i, both.slice(0, at))
	const pages = rows && takePages(page.i, page.i, both.slice(at + between.length))
	return pages && done(rows, moved(pages, at - (row.end - row.start)))
}
