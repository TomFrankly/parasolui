/**
 * A source whose rows live in a database the app queries as it goes (docs/query-sources-plan.md,
 * core/remote-query has the protocol, core/sql answers it from SQLite). Like PagedSource it holds
 * only the rows near the screen; unlike it, it writes, opens pages and remembers the views it has
 * shown.
 *
 *   const source = new QuerySource('learnsets', fields, {
 *     query: (req, signal) => post('/api/query', req, signal),
 *     records: (req, signal) => post('/api/records', req, signal),
 *     write: (req) => post('/api/write', req),
 *     saveBody: (w) => post('/api/body', w),
 *   }, { onLabels: (l) => names.add(l) })
 *
 * - One request per view state: the count and the first windows come back together, with the
 *   names of every relation the rows point at (`onLabels`).
 * - Scrolling asks only for the windows it lacks (several in one request), plus `prefetch` pages
 *   past the edge in the direction it's moving.
 * - The last `cache` view states keep what they fetched: going back to one shows it at once and
 *   asks again in the background only when it's older than `fresh` ms (stale-while-revalidate).
 * - A new view state keeps the rows before it on screen (`stale`) until its first answer, rather
 *   than blanking to stand-ins.
 * - A write shows at once, goes to the server, and is taken back if the server says no. Undo
 *   writes the values before. Other cached view states are dropped (their order may have changed).
 * - A long list comes cut to `cap` values, what a cell draws. The source knows which are cut and
 *   fetches the whole row before one is written over (`loadValues`), so undo has all of it.
 * - A row's page loads when it's opened (`bodyLoaded` says when) and saves `bodyDelay` ms after
 *   the last change, so typing in a long page sends it once a pause, not once a key. One that
 *   can't be read isn't an empty page: `bodyLoaded` stays false and `bodyError` says why, until
 *   `loadBody` (Try again) or `open` (the row opened again) reads it.
 * - As the page leaves (closed, reloaded, hidden) the pages waiting to save are sent. A message
 *   to a worker or a server may not arrive any more: with `keepUnsaved` whatever isn't confirmed
 *   also goes to localStorage, and the next visit sends it.
 *
 * It does what PagedSource does with a view (isPaged: table and list, no groups); `has(id)` lets
 * a row that isn't in the window stay open. With `supports.group` (the transport answers groups,
 * `perGroup` and summaries, as core/sql does) it also arranges: `arrange()` asks for a view's
 * groups with their counts and each group's first rows, or the first rows of a flat view, and its
 * calculations, so a board, a grouped table or list, a gallery, a calendar and a graph show over
 * it (the view model's `arranges`). `summarize()` works out a flat table's calculations.
 */
import { untrack } from 'svelte'
import { SvelteMap } from 'svelte/reactivity'
import { changeTime, keepUnsaved, onPageLeave, type Change, type KeptUnsaved } from '@parasolui/ui/unsaved'
import type { Abilities, CellData, CellRef, DataSource, Edit, Field, TextEdit, Value } from '../core/model'
import type { FilterItem } from '../core/view'
import type { PictureValue } from '../core/picture'
import type { FieldKinds } from '../core/kinds'
import { HeldIndex, isPendingRow, pageQueryKey, type PageQuery, type PageRow, type PagedSupports } from '../core/paged'
import { WINDOW_MAX, type BodyWrite, type FieldWrite, type ImageWrite, type QueryAnswer, type QueryGroupHead, type QueryGroupRule, type QueryRequest, type RecordAnswer, type RecordRequest, type WriteAnswer, type WriteRequest } from '../core/remote-query'
import { typeOf } from '../core/types'
import { errorText } from '@parasolui/ui/sync'

export type QueryTransport = {
	query(req: QueryRequest, signal: AbortSignal): Promise<QueryAnswer>
	records?(req: RecordRequest, signal?: AbortSignal): Promise<RecordAnswer>
	write?(req: WriteRequest): Promise<WriteAnswer>
	saveBody?(w: BodyWrite): Promise<unknown>
	/** Keeps a property's settings (a page's cover height, a select's options). Without it, they last until a reload. */
	saveField?(w: FieldWrite): Promise<unknown>
	/** Stores a picture put in a row (a page's cover, an image property) and answers the value the row keeps. */
	putImage?(w: ImageWrite): Promise<Value>
}

export type QuerySourceOptions = {
	/** Rows per window (100). */
	pageSize?: number
	/** Windows held for the view state shown (40); the ones used longest ago go first. */
	maxPages?: number
	/** View states remembered (8). 0 forgets each as soon as another shows. */
	cache?: number
	/** How long a remembered view state counts as fresh, ms (30 s): older, it's shown and asked again. */
	fresh?: number
	/** Windows fetched ahead in the scroll direction (1). */
	prefetch?: number
	/**
	 * Keep the rows before on screen until a new view state's first answer (off). Measured on
	 * Learnsets at 4x CPU: stand-ins drew the first frame 424–607 ms after a sort, the rows before
	 * 754–983 ms, with real rows at the same time either way (docs/fast-apps.md).
	 */
	keepPrevious?: boolean
	/** The most values of a list field a window sends (50): a cell, not the whole list. Needs the transport's `records`, which fetches the rest before an edit; without it lists come whole. */
	cap?: number
	/** Milliseconds after a page's last change before it saves (600). */
	bodyDelay?: number
	/**
	 * Keeps edits and pages not confirmed saved in localStorage as the page leaves, under this key, and
	 * sends them on the next visit before anything is read. Each is sent only where the database still
	 * has what this page last saw there, so a newer save made elsewhere stays. For a database on the
	 * device (a worker, an app's main process); with one on a server, put the person's id in the key.
	 */
	keepUnsaved?: string
	supports?: PagedSupports
	kinds?: FieldKinds
	open?: boolean
	/** The names of the records rows point at, as they come. */
	onLabels?: (labels: Record<string, string>) => void
	/** Each answer's timing: the database's (`ms`) and the whole trip. */
	onTiming?: (t: { kind: 'query' | 'records' | 'write'; db: number | undefined; trip: number; windows: number }) => void
	/**
	 * Writes kept outside the row cache (a sync engine's pending queue): a row as the views see it is
	 * what this returns for its cached values (`undefined` when it isn't held, or the row is gone).
	 * Read in `cell()`, so it's reactive when what it reads is. With it, a write doesn't touch the
	 * row cache: the transport's `write` takes it, the app's overlay shows it, and the authority's
	 * change comes back through `applyChanges`. Rollback is the overlay dropping it.
	 */
	overlay?: (row: string, values: Record<string, Value> | undefined) => Record<string, Value> | undefined
	/**
	 * Where the row values live: an app's own row store (a client database the sync engine also
	 * writes) instead of the source's Map. `get` is read in `cell()` after `track(row, field)`, so
	 * either can make the read reactive; the default is a Map reactive by row.
	 */
	rows?: RowCache
}

/** A row cache a QuerySource can keep its values in (the `rows` option): a Map's reads and writes. */
export interface RowCache {
	get(row: string): Record<string, Value> | undefined
	set(row: string, values: Record<string, Value>): unknown
	has(row: string): boolean
	delete(row: string): unknown
	keys(): Iterable<string>
	readonly size: number
	/** Called in `cell()` before `get`: makes that cell's read depend on what changes it. */
	track?(row: string, field: string): void
}

/** A change to rows from elsewhere (another client, the server): `put` sets these fields, `del` takes the row away. */
export type OutsideChange = { row: string; op: 'put' | 'del'; fields?: Record<string, Value> }

const EMPTY: CellData = { value: null, origin: 'none' }

/**
 * What a view asks of a source that arranges (`arrange`): its query, its group rule, how many rows
 * of each group to hold (`limit`, or `limits[key]`; a flat view's rows are the group ''), the groups
 * folded (none of their rows) and its calculations.
 */
export type ArrangeRequest = {
	query: PageQuery
	group: QueryGroupRule | null
	limit: number
	limits?: Record<string, number>
	skip?: string[]
	summaries?: { field: string; kind: string }[]
}
/** A source's answer to `arrange`: how many rows match, the groups with their counts, each group's rows held (a flat view's under ''), the calculations by `field:kind`. */
export type Arranged = { key: string; total: number; groups: QueryGroupHead[] | null; rows: Record<string, string[]>; summaries: Record<string, string> }
const arrangeKey = (r: ArrangeRequest) => JSON.stringify([pageQueryKey(r.query), r.group, r.limit, r.limits ?? null, r.skip ?? null, r.summaries ?? null])

type Entry = {
	key: string
	query: PageQuery
	total: number | null
	pages: Map<number, PageRow[]>
	at: number
}
type Step = { label: string; before: Edit[]; after: Edit[] }

/** Something sent or waiting to be: a page, with what the database may have in its place (as read, and each one sent), or a write, with the values before. */
type Unsaved = { at: number; sending?: Promise<unknown>; body?: { row: string; doc: unknown; had: unknown[] }; edits?: Edit[]; back?: Edit[] }

/** Whether two JSON values are the same, whatever order their keys are in (a database may reorder them). */
function sameJSON(a: unknown, b: unknown): boolean {
	if (a === b) return true
	if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
	const [x, y] = [a, b] as Record<string, unknown>[]
	const keys = Object.keys(x)
	return keys.length === Object.keys(y).length && keys.every((k) => Object.hasOwn(y, k) && sameJSON(x[k], y[k]))
}

/** Sends a source's waiting pages as the page leaves, holding the source weakly: the window would otherwise keep every one ever made. */
function leaving(source: WeakRef<QuerySource>) {
	const stop = onPageLeave(() => {
		const s = source.deref()
		if (s) s.flush().catch((err) => (s.error = errorText(err)))
		else stop()
	})
}

export class QuerySource implements DataSource {
	readonly paged = true
	readonly reactive = true
	readonly db: string
	fields = $state<Field[]>([])
	can: Abilities
	kinds?: FieldKinds
	readonly supports: PagedSupports
	readonly pageSize: number
	readonly maxPages: number

	total = $state<number | null>(null)
	inFlight = $state(0)
	error = $state<string | null>(null)
	stale = $state(false)
	canUndo = $state(false)
	canRedo = $state(false)

	#t: QueryTransport
	#o: Required<Pick<QuerySourceOptions, 'cache' | 'fresh' | 'prefetch' | 'keepPrevious' | 'cap' | 'bodyDelay'>> & QuerySourceOptions
	#entries = new Map<string, Entry>()
	#cur: Entry
	/** What's on screen while `#cur` has no answer yet (keepPrevious). */
	#shown: Entry | null = null
	#gen = 0
	#ctl = new AbortController()
	#asking = new Set<number>()
	/** Row values by id: every held window's, and records opened. */
	/** Each row's values. Reactive by row: a window arriving wakes the cells of its rows, not every cell drawn. */
	#values: RowCache
	/** The fields whose lists a window may have cut short (`cap`), by row, until the whole row comes. */
	#cut = new Map<string, Set<string>>()
	/** Whole rows on their way (`loadValues`). */
	#wholes = new Map<string, Promise<void>>()
	/** Writes, undos and redos waiting for a cut value's whole, in the order they were made. */
	#line: Promise<void> | null = null
	#inLine = false
	#version = $state(0)
	#wanted: [number, number] = [0, 0]
	#dir = 1
	#started = false
	#undo: Step[] = []
	#redo: Step[] = []
	#bodies = new Map<string, unknown>()
	#bodyLoading = new Set<string>()
	/** The page requests under way, and why a page's last one failed (it reads as empty since). */
	#bodyAsks = new Map<string, Promise<void>>()
	#bodyFailed = new Map<string, unknown>()
	#bodyTimers = new Map<string, ReturnType<typeof setTimeout>>()
	/** What isn't confirmed saved, and what the database may have of it: a page by row, a write by number. */
	#unsaved = new Map<string, Unsaved>()
	#writes = 0
	#keeping: KeptUnsaved | null = null
	#bodyVersion = $state(0)
	#opened = new Set<string>()
	/** Rows taken away from outside: not asked for again when a view still draws them. */
	#gone = new Set<string>()
	/**
	 * Outside changes by row, numbered: an answer asked for before a change came may carry the
	 * values from before it, so a row's patch newer than the request goes back over the answer.
	 * Kept while a request older than it is out.
	 */
	#patches = new Map<string, { n: number; fields: Record<string, Value> }>()
	#patchN = 0
	#out = new Map<number, number>()
	#outN = 0

	/**
	 * The arrangement shown (`arrange`): the last answer, kept while a newer request is on its way so
	 * the view doesn't blank. Null until the first comes.
	 */
	arranged = $state.raw<Arranged | null>(null)
	/** Whether the arrangement shown answers the one last asked for. */
	arrangedFresh = $state(false)
	#arrange: { key: string; req: ArrangeRequest } | null = null
	#arrangeGen = 0
	#arrangeCtl = new AbortController()
	/** Calculations of a flat (positional) view, by request key (`summarize`). */
	#sums = $state.raw<{ key: string; value: Record<string, string> } | null>(null)
	#sumsAsked = ''

	/** Changes a property's settings here at once and sends them to `saveField`. Present only with it. */
	updateField?: (id: string, patch: Partial<Omit<Field, 'id'>>) => void
	/** Puts a picture in a row through the transport's `putImage`: shown at once unless it's a file to store first. Present only with it. */
	putImage?: (row: string, field: string, file: Blob | PictureValue | null) => Promise<void>

	constructor(db: string, fields: Field[], transport: QueryTransport, options: QuerySourceOptions = {}) {
		this.db = db
		this.fields = fields
		this.#t = transport
		this.#values = options.rows ?? new SvelteMap<string, Record<string, Value>>()
		this.#o = { cache: 8, fresh: 30_000, prefetch: 1, keepPrevious: false, cap: 50, bodyDelay: 600, ...options }
		this.pageSize = Math.max(1, Math.floor(options.pageSize ?? 100))
		this.maxPages = Math.max(3, Math.floor(options.maxPages ?? 40))
		this.supports = options.supports ?? {}
		this.kinds = options.kinds
		this.can = { edit: !!transport.write, moveRows: false, editFields: false, undo: !!transport.write, addRow: false, open: options.open ?? true }
		const q: PageQuery = { sorts: [], filters: [], match: 'all', search: '' }
		this.#cur = { key: pageQueryKey(q), query: q, total: null, pages: new Map(), at: Date.now() }
		this.#entries.set(this.#cur.key, this.#cur)
		this.#wanted = [0, this.pageSize]
		if (options.keepUnsaved) this.#keep(options.keepUnsaved)
		else if (transport.saveBody && typeof window !== 'undefined') leaving(new WeakRef(this))
		const saveField = transport.saveField
		if (saveField)
			this.updateField = (id, patch) => {
				const i = this.fields.findIndex((f) => f.id === id)
				if (i < 0) return
				const field = { ...this.fields[i], ...patch }
				this.fields[i] = field
				saveField({ db: this.db, field: $state.snapshot(field) as Field, patch }).catch((err) => (this.error = err instanceof Error ? err.message : String(err)))
			}
		const putImage = transport.putImage
		if (putImage)
			this.putImage = async (row, field, file) => {
				// A picture value (picked or reframed) or a removal shows at once; a file shows once it's stored.
				if (!(file instanceof Blob)) this.applyChanges([{ row, op: 'put', fields: { [field]: file } }])
				try {
					const value = await putImage({ db: this.db, row, field, file })
					this.applyChanges([{ row, op: 'put', fields: { [field]: value } }])
				} catch (err) {
					this.error = err instanceof Error ? err.message : String(err)
				}
			}
	}

	/** Where each held row sits in the query shown (the rows before, while a new query's first answer comes). */
	#held = $derived.by(() => {
		void this.#version
		const e = this.#shown ?? this.#cur
		return new HeldIndex(e.pages, this.pageSize, e.total ?? 0)
	})

	/**
	 * The rows held, in the query's order (no stand-ins): the views work from `total`, `rowAt` and
	 * `positionOf` (DataSource's positional rows), never from an array as long as the query.
	 */
	get rows(): string[] {
		return this.#held.order
	}

	/** The id of the row at position `i` when it's held, else undefined (a stand-in draws there). */
	rowAt(i: number): string | undefined {
		void this.#version
		const e = this.#shown ?? this.#cur
		const id = e.pages.get(Math.floor(i / this.pageSize))?.[i % this.pageSize]?.id
		return id !== undefined && this.#held.pos.get(id) === i ? id : undefined
	}

	/** Where a held row sits in the query shown; -1 when it isn't held. */
	positionOf(id: string): number {
		return this.#held.pos.get(id) ?? -1
	}

	isPending(id: string): boolean {
		return isPendingRow(id)
	}

	/** Whether a row is known here: in a window held, or opened. */
	has(id: string): boolean {
		return this.#values.has(id) || this.#opened.has(id)
	}

	get query(): PageQuery {
		return this.#cur.query
	}

	cell(row: string, field: string): CellData {
		this.#values.track?.(row, field)
		const synced = this.#values.get(row)
		const v = this.#o.overlay ? this.#o.overlay(row, synced) : synced
		if (!v) {
			if (!synced && !this.isPending(row) && !this.#gone.has(row)) this.#loadRecord(row)
			return EMPTY
		}
		const value = v[field] ?? null
		return { value, origin: value == null ? 'none' : 'typed' }
	}

	setQuery(q: PageQuery) {
		const key = pageQueryKey(q)
		if (key === this.#cur.key && this.#started) return
		this.#started = true
		this.#ctl.abort()
		this.#ctl = new AbortController()
		this.#asking.clear()
		this.inFlight = 0
		this.#gen++
		const was = this.#cur
		const hit = this.#entries.get(key)
		if (hit && this.#o.cache > 0) {
			// Remembered: shown now; asked again behind it when it's old.
			this.#entries.delete(key)
			this.#entries.set(key, hit)
			this.#cur = hit
			this.#shown = null
			this.total = hit.total
			this.stale = false
			if (Date.now() - hit.at > this.#o.fresh) {
				// Shown as it was while it's asked again, count and all.
				this.#shown = { ...hit, pages: hit.pages }
				hit.pages = new Map()
				hit.total = null
				hit.at = Date.now()
				this.stale = true
			}
		} else {
			this.#cur = { key, query: q, total: null, pages: new Map(), at: Date.now() }
			this.#shown = this.#o.keepPrevious && was.total !== null ? was : null
			this.stale = this.#shown !== null
			if (!this.#shown) this.total = null
			this.#remember(this.#cur)
		}
		if (this.#o.cache <= 0) this.#entries.clear()
		this.#version++
		this.#load(true)
	}

	ask(q: PageQuery) {
		const key = pageQueryKey(q)
		if (key === this.#cur.key && this.#started) return
		queueMicrotask(() => this.setQuery(q))
	}

	refresh() {
		this.#entries.clear()
		this.#cur = { ...this.#cur, total: this.#cur.total, pages: new Map(), at: Date.now() }
		this.#remember(this.#cur)
		this.#gen++
		this.#ctl.abort()
		this.#ctl = new AbortController()
		this.#asking.clear()
		this.#version++
		this.#load(true)
	}

	#remember(e: Entry) {
		this.#entries.set(e.key, e)
		while (this.#entries.size > Math.max(1, this.#o.cache)) {
			const oldest = this.#entries.keys().next().value!
			if (oldest === this.#cur.key) break
			this.#entries.delete(oldest)
		}
		this.#trimValues()
	}

	want(from: number, to: number) {
		untrack(() => {
			const f = Math.max(0, Math.floor(from))
			if (f !== this.#wanted[0]) this.#dir = f > this.#wanted[0] ? 1 : -1
			this.#wanted = [f, Math.max(0, Math.ceil(to))]
			if (!this.#started) {
				this.#started = true
				this.#gen++
				this.#load(true)
			} else this.#load(false)
		})
	}

	#needed(): number[] {
		const [from, to] = this.#wanted
		const first = Math.floor(from / this.pageSize)
		const last = Math.floor(Math.max(from, to - 1) / this.pageSize)
		const out: number[] = []
		for (let p = first; p <= last; p++) out.push(p)
		// Ahead in the direction of travel.
		for (let k = 1; k <= this.#o.prefetch; k++) out.push(this.#dir > 0 ? last + k : first - k)
		const total = this.#cur.total
		// Before the count is known, the server cuts what's past the end.
		return out.filter((p) => p >= 0 && (total === null || p * this.pageSize < total))
	}

	/** Asks for the windows the screen needs that aren't held or on their way: one request. `first`: the view state's opening request (with the count). */
	#load(first: boolean) {
		const e = this.#cur
		const missing: number[] = []
		for (const p of this.#needed()) {
			const held = e.pages.get(p)
			if (held) {
				e.pages.delete(p)
				e.pages.set(p, held)
			} else if (!this.#asking.has(p)) missing.push(p)
		}
		if (!missing.length && !(first && e.total === null)) return
		// Only a view state's opening request counts (one count per state, however the screen moves meanwhile).
		void this.#ask(missing, first)
	}

	async #ask(pages: number[], count: boolean) {
		const gen = this.#gen
		const e = this.#cur
		const signal = this.#ctl.signal
		for (const p of pages) this.#asking.add(p)
		this.inFlight++
		// Neighbouring windows go as one.
		const runs: [number, number][] = []
		for (const p of [...pages].sort((a, b) => a - b)) {
			const r = runs[runs.length - 1]
			if (r && r[1] === p - 1) r[1] = p
			else runs.push([p, p])
		}
		const req: QueryRequest = {
			db: this.db,
			query: e.query,
			cap: this.#cap,
			count,
			windows: runs.map(([a, b]) => ({ offset: a * this.pageSize, limit: (b - a + 1) * this.pageSize })),
		}
		const t0 = performance.now()
		const token = this.#start()
		let answer: QueryAnswer
		try {
			answer = await this.#t.query(req, signal)
		} catch (err) {
			this.#end(token)
			if (gen !== this.#gen) return
			for (const p of pages) this.#asking.delete(p)
			this.inFlight = Math.max(0, this.inFlight - 1)
			if (!signal.aborted) this.error = err instanceof Error ? err.message : String(err)
			return
		}
		if (gen !== this.#gen || signal.aborted) return this.#end(token)
		this.#o.onTiming?.({ kind: 'query', db: answer.ms, trip: performance.now() - t0, windows: runs.length })
		for (const p of pages) this.#asking.delete(p)
		this.inFlight = Math.max(0, this.inFlight - 1)
		this.error = null
		if (answer.labels && Object.keys(answer.labels).length) this.#o.onLabels?.(answer.labels)
		if (count && answer.total >= 0) {
			e.total = answer.total
			this.total = answer.total
		}
		runs.forEach(([a], i) => {
			const rows = answer.windows[i]?.rows ?? []
			for (let k = 0; k * this.pageSize < rows.length; k++) {
				const chunk = rows.slice(k * this.pageSize, (k + 1) * this.pageSize)
				e.pages.delete(a + k)
				e.pages.set(a + k, chunk)
				for (const r of chunk) this.#windowed(token, r)
			}
		})
		this.#end(token)
		this.#shown = null
		this.stale = false
		this.#evict()
		this.#version++
		this.#load(false)
	}

	#evict() {
		const pages = this.#cur.pages
		if (pages.size <= this.maxPages) return
		const keep = new Set(this.#needed())
		for (const p of [...pages.keys()]) {
			if (pages.size <= this.maxPages) break
			if (!keep.has(p)) pages.delete(p)
		}
		this.#trimValues()
	}

	/** Drops values no held window or open row needs, once there are many: memory stays the size of what's held. */
	#trimValues() {
		const limit = (this.maxPages * (Math.max(1, this.#o.cache) + 1) + 4) * this.pageSize
		if (this.#values.size <= limit) return
		const keep = new Set<string>(this.#opened)
		for (const e of this.#entries.values()) for (const rows of e.pages.values()) for (const r of rows) keep.add(r.id)
		for (const rows of Object.values(this.arranged?.rows ?? {})) for (const id of rows) keep.add(id)
		for (const id of this.#values.keys()) if (!keep.has(id)) (this.#values.delete(id), this.#cut.delete(id))
	}

	/** The most of a list a window sends: all of it when there's no way to ask for the rest. */
	get #cap() {
		return this.#t.records ? this.#o.cap : undefined
	}
	/** Takes a window's row, noting the lists that may be cut short. All of one held from before goes on showing, but is asked for again before it's written. */
	#windowed(token: number, r: PageRow) {
		const sent = r.values ?? {}
		const values = { ...this.#fresh(token, r.id, sent) }
		const cap = this.#cap
		const cut = new Set<string>()
		if (cap !== undefined)
			for (const [k, v] of Object.entries(values)) {
				if (!Array.isArray(v) || v.length < cap || v !== sent[k]) continue
				cut.add(k)
				const held = this.#values.get(r.id)?.[k]
				if (Array.isArray(held) && held.length > v.length && v.every((x, i) => x === held[i])) values[k] = held
			}
		if (cut.size) this.#cut.set(r.id, cut)
		else this.#cut.delete(r.id)
		this.#values.set(r.id, values)
	}
	/** Takes a row whole, as `records` sends it. */
	#whole(token: number, r: PageRow) {
		this.#cut.delete(r.id)
		this.#values.set(r.id, this.#fresh(token, r.id, r.values ?? {}))
	}

	loadValues(cells: CellRef[]): Promise<void> | undefined {
		const ids = [...new Set(cells.flatMap((c) => (this.#cut.get(c.row)?.has(c.field) ? [c.row] : [])))]
		if (!ids.length) return undefined
		const ask = ids.filter((id) => !this.#wholes.has(id))
		if (ask.length) {
			const token = this.#start()
			const asked = this.#t.records!({ db: this.db, ids: ask })
				.then((a) => {
					if (a.labels && Object.keys(a.labels).length) this.#o.onLabels?.(a.labels)
					for (const r of a.rows) if (!this.#gone.has(r.id)) this.#whole(token, r)
					for (const id of ask) this.#cut.delete(id)
					this.#version++
				})
				.finally(() => {
					this.#end(token)
					for (const id of ask) this.#wholes.delete(id)
				})
			for (const id of ask) this.#wholes.set(id, asked)
		}
		return Promise.all(ids.map((id) => this.#wholes.get(id))).then(() => {})
	}

	/** Puts a change in line when a value it writes over is only partly here, or changes before it are waiting: the values before must be whole for undo. False: make it now. */
	#later(cells: CellRef[], change: () => void): boolean {
		const wait = this.loadValues(cells)
		if (!wait && (!this.#line || this.#inLine)) return false
		const mine: Promise<void> = Promise.all([wait, this.#line])
			.then(() => {
				this.#inLine = true
				try {
					change()
				} finally {
					this.#inLine = false
				}
			})
			.catch((err): void => {
				this.error = `Couldn't save: ${errorText(err)}`
			})
			.finally(() => {
				if (this.#line === mine) this.#line = null
			})
		this.#line = mine
		return true
	}

	/** Fetches rows by position (DataSource.loadRows), beside the windows the screen asks for. */
	async loadRows(from: number, to: number): Promise<string[]> {
		const token = this.#start()
		try {
			const windows = []
			for (let at = from; at < to; at += WINDOW_MAX) windows.push({ offset: at, limit: Math.min(WINDOW_MAX, to - at) })
			const a = await this.#t.query({ db: this.db, query: this.#cur.query, cap: this.#cap, count: false, windows }, new AbortController().signal)
			if (a.labels && Object.keys(a.labels).length) this.#o.onLabels?.(a.labels)
			const rows = a.windows.flatMap((w) => w.rows).filter((r) => !this.#gone.has(r.id))
			for (const r of rows) this.#windowed(token, r)
			return rows.map((r) => r.id)
		} finally {
			this.#end(token)
		}
	}

	/** A request going out: returns its token. Its answer's rows get the patches made since (`#settle`). */
	#start(): number {
		this.#out.set(++this.#outN, this.#patchN)
		return this.#outN
	}
	/** A row's values from an answer asked for at `token`, with outside changes since laid over them. */
	#fresh(token: number, id: string, values: Record<string, Value>): Record<string, Value> {
		const p = this.#patches.get(id)
		return p && p.n > (this.#out.get(token) ?? Infinity) ? { ...values, ...p.fields } : values
	}
	#end(token: number) {
		this.#out.delete(token)
		const oldest = Math.min(...this.#out.values())
		for (const [id, p] of this.#patches) if (p.n <= oldest) this.#patches.delete(id)
	}

	/** Every value of a row not in a window (a row opened by link), and its page. */
	#loadRecord(id: string, body = false) {
		if (!this.#t.records || this.#opened.has(id) && !body) return
		this.#opened.add(id)
		const again = this.#bodyFailed.has(id)
		if (body) this.#bodyLoading.add(id)
		const asked = Promise.resolve().then(async () => {
			const t0 = performance.now()
			const token = this.#start()
			try {
				const a = await this.#t.records!({ db: this.db, ids: [id], body })
				this.#o.onTiming?.({ kind: 'records', db: undefined, trip: performance.now() - t0, windows: 0 })
				if (a.labels && Object.keys(a.labels).length) this.#o.onLabels?.(a.labels)
				for (const r of a.rows) if (!this.#gone.has(r.id)) this.#whole(token, r)
				// A page typed in while it was asked for again keeps what was typed.
				if (body && (!again || this.#bodyFailed.delete(id)) && !this.#unsaved.has(`body:${id}`)) this.#bodies.set(id, a.bodies?.[id] ?? null)
			} catch (err) {
				this.error = err instanceof Error ? err.message : String(err)
				// Not an empty page: typing in one would save over the text that's there.
				if (body && !this.#bodies.has(id)) this.#bodyFailed.set(id, err)
			}
			this.#end(token)
			this.#bodyLoading.delete(id)
			this.#version++
			if (body) {
				this.#bodyAsks.delete(id)
				this.#bodyVersion++
			}
		})
		if (body) this.#bodyAsks.set(id, asked)
	}

	/** Opens a row: fetches all its values (a window sends lists cut short) and its page, again when it couldn't be read. */
	open(id: string) {
		if (this.isPending(id)) return
		if (!this.#bodies.has(id) && !this.#bodyLoading.has(id)) this.#loadRecord(id, true)
	}

	// ---------------------------------------------------------------------------------------------
	// Pages

	body(row: string): unknown {
		void this.#bodyVersion
		if (this.#bodies.has(row)) return this.#bodies.get(row)
		if (!this.#bodyFailed.has(row)) untrack(() => this.open(row))
		return null
	}

	/** Whether a row's page has come (an editor waits for it: it reads its document once). Asking starts it coming. */
	bodyLoaded(row: string): boolean {
		void this.#bodyVersion
		if (this.#bodies.has(row)) return true
		if (!this.#bodyFailed.has(row)) untrack(() => this.open(row))
		return false
	}

	/** Why a row's page couldn't be read (DataSource.bodyError), until it is. */
	bodyError(row: string): string | null {
		void this.#bodyVersion
		return this.#bodyFailed.has(row) ? errorText(this.#bodyFailed.get(row)) : null
	}

	/** Fetches a row's page without opening it; asks again after one that failed. */
	async loadBody(row: string): Promise<void> {
		if (!this.#t.records || this.isPending(row)) return
		if (this.#bodies.has(row) && !this.#bodyFailed.has(row)) return
		if (!this.#bodyAsks.has(row)) this.#loadRecord(row, true)
		await this.#bodyAsks.get(row)
		if (this.#bodyFailed.has(row)) throw this.#bodyFailed.get(row)
	}

	setBody(row: string, doc: unknown) {
		this.#bodyFailed.delete(row)
		const was = this.#bodies.get(row) ?? null
		this.#bodies.set(row, doc)
		if (!this.#t.saveBody) return
		const u = this.#unsaved.get(`body:${row}`)
		this.#unsaved.set(`body:${row}`, { at: changeTime(), body: { row, doc, had: u?.body?.had ?? [was] } })
		clearTimeout(this.#bodyTimers.get(row))
		this.#bodyTimers.set(
			row,
			setTimeout(() => void this.#saveBody(row).catch((err) => (this.error = errorText(err))), this.#o.bodyDelay),
		)
	}

	/** Sends a row's page. One that fails is still unsaved: the next change, or `flush`, sends it again. */
	async #saveBody(row: string) {
		clearTimeout(this.#bodyTimers.get(row))
		this.#bodyTimers.delete(row)
		const id = `body:${row}`
		const u = this.#unsaved.get(id)
		if (!u?.body) return
		const { doc, had } = u.body
		// It may get there even if the answer doesn't.
		if (!had.includes(doc)) had.push(doc)
		try {
			await (u.sending = this.#t.saveBody!({ db: this.db, row, doc }))
		} catch (err) {
			u.sending = undefined
			throw err
		}
		const now = this.#unsaved.get(id)
		if (now === u) this.#unsaved.delete(id)
		else if (now?.body) now.body.had = [doc]
		this.#keeping?.confirmed()
	}

	/** Sends every page waiting to save now (before the page closes), and any whose save failed. Settles once everything sent is saved. */
	async flush() {
		if (this.#line) await this.#line
		await Promise.all([...this.#unsaved.values()].map((u) => u.sending ?? (u.body && this.#saveBody(u.body.row))))
	}

	/** `keepUnsaved`: what an earlier visit left is sent first, and every request waits for that. */
	#keep(key: string) {
		const keeping = (this.#keeping = keepUnsaved(
			key,
			() => [...this.#unsaved].map(([id, { at, body, edits, back }]): Change => ({ id, at, value: { body, edits, back } })),
			() => void this.flush().catch((err) => (this.error = errorText(err))),
		))
		const left = keeping.left() as Change<Unsaved>[]
		if (!left.length) return keeping.taken()
		const t = this.#t
		const sent = (async () => {
			for (const { value } of left) {
				const { body, edits, back } = value ?? {}
				if (body && t.saveBody && t.records) {
					const a = await t.records({ db: this.db, ids: [body.row], body: true })
					if (body.had.some((doc) => sameJSON(doc, a.bodies?.[body.row] ?? null)) && (a.rows.length || a.bodies?.[body.row])) await t.saveBody({ db: this.db, row: body.row, doc: body.doc })
				}
				if (edits && back && t.write && t.records) {
					const a = await t.records({ db: this.db, ids: [...new Set(edits.map((e) => e.row))] })
					const values = new Map(a.rows.map((r) => [r.id, r.values ?? {}]))
					const still = edits.filter((e, i) => values.has(e.row) && sameJSON(values.get(e.row)![e.field] ?? null, back[i].value ?? null))
					if (still.length) await t.write({ db: this.db, edits: still })
				}
			}
			keeping.taken()
		})().catch((err) => {
			// It stays where it is for the next visit.
			this.error = errorText(err)
		})
		const after = <A extends unknown[], R>(ask: (...a: A) => Promise<R>) => (...a: A) => sent.then(() => ask(...a))
		this.#t = {
			...t,
			query: after(t.query.bind(t)),
			...(t.records ? { records: after(t.records.bind(t)) } : {}),
			...(t.write ? { write: after(t.write.bind(t)) } : {}),
			...(t.saveBody ? { saveBody: after(t.saveBody.bind(t)) } : {}),
		}
	}

	// ---------------------------------------------------------------------------------------------
	// Writes

	write(edits: Edit[], label = 'Edit') {
		const byId = new Map(this.fields.map((f) => [f.id, f]))
		const live = edits.filter((e) => byId.has(e.field) && !byId.get(e.field)!.readOnly && this.#values.has(e.row))
		if (!live.length || !this.#t.write || this.#later(live, () => this.write(edits, label))) return
		const shown = (row: string) => (this.#o.overlay ? this.#o.overlay(row, this.#values.get(row)) : this.#values.get(row)) ?? {}
		const before: Edit[] = live.map((e) => ({ row: e.row, field: e.field, value: shown(e.row)[e.field] ?? null }))
		this.#undo.push({ label, before, after: live })
		this.#redo = []
		this.#send(live, before)
	}

	writeText(edits: TextEdit[], label = 'Edit'): TextEdit[] {
		const byId = new Map(this.fields.map((f) => [f.id, f]))
		const out: Edit[] = []
		const left: TextEdit[] = []
		for (const e of edits) {
			const f = byId.get(e.field)
			if (!f || f.readOnly) {
				left.push(e)
				continue
			}
			if (!e.text.trim() && f.type !== 'checkbox') out.push({ row: e.row, field: e.field, value: null })
			else {
				const p = typeOf(f, this.kinds).parse(e.text, f)
				if (p.value !== undefined) out.push({ row: e.row, field: e.field, value: p.value })
				else left.push(e)
			}
		}
		this.write(out, label)
		return left
	}

	undo() {
		if (this.#later([], () => this.undo())) return
		const s = this.#undo.pop()
		if (!s) return
		this.#redo.push(s)
		this.#send(s.before, s.after)
	}

	redo() {
		if (this.#later([], () => this.redo())) return
		const s = this.#redo.pop()
		if (!s) return
		this.#undo.push(s)
		this.#send(s.after, s.before)
	}

	/** Shows `edits` now and sends them; puts `back` if the server says no. */
	#send(edits: Edit[], back: Edit[]) {
		this.canUndo = this.#undo.length > 0
		this.canRedo = this.#redo.length > 0
		if (this.#o.overlay) {
			// The overlay shows it and the authority's change comes back through applyChanges: the row cache waits for that.
			this.#t.write!({ db: this.db, edits }).catch((err) => (this.error = `Couldn't save: ${err instanceof Error ? err.message : String(err)}`))
			return
		}
		this.#apply(edits)
		const t0 = performance.now()
		const id = `write:${++this.#writes}`
		const sending = this.#t.write!({ db: this.db, edits })
		this.#unsaved.set(id, { at: changeTime(), edits, back, sending })
		const answered = () => {
			this.#unsaved.delete(id)
			this.#keeping?.confirmed()
		}
		sending.then(
			(a) => {
				answered()
				this.#o.onTiming?.({ kind: 'write', db: undefined, trip: performance.now() - t0, windows: 0 })
				if (a.labels && Object.keys(a.labels).length) this.#o.onLabels?.(a.labels)
				for (const r of a.rows)
					if (this.#values.has(r.id)) {
						this.#values.set(r.id, { ...this.#values.get(r.id), ...r.values })
						for (const k of Object.keys(r.values ?? {})) this.#cut.get(r.id)?.delete(k)
					}
				// Other view states' order and counts may have changed: forget them (this one keeps its rows where they are).
				for (const k of [...this.#entries.keys()]) if (k !== this.#cur.key) this.#entries.delete(k)
				this.#version++
			},
			(err) => {
				answered()
				this.#apply(back)
				this.error = `Couldn't save: ${err instanceof Error ? err.message : String(err)}`
			},
		)
	}

	#apply(edits: Edit[]) {
		for (const e of edits) {
			const v = this.#values.get(e.row)
			if (!v) continue
			this.#values.set(e.row, { ...v, [e.field]: e.revert ? null : (e.value ?? null) })
			this.#cut.get(e.row)?.delete(e.field)
		}
		this.#version++
	}

	// ---------------------------------------------------------------------------------------------
	// Changes from outside

	/**
	 * Takes changes the authority made (another client's, or this one's own coming back): a row held
	 * gets the fields given in place, a deleted row goes. A change that could move rows in or out of
	 * the view on screen, or change its order or count, asks it again in place (its rows stay on
	 * screen until the answer): a delete, a row that isn't held (it may be new), or a field the view
	 * filters, sorts or searches by. Other remembered view states it could move are asked again when
	 * next shown. Returns whether the view on screen is being asked again.
	 */
	applyChanges(changes: OutsideChange[]): boolean {
		if (!changes.length) return false
		const fields = new Set<string>()
		let membership = false
		for (const c of changes) {
			if (c.op === 'del') {
				this.#values.delete(c.row)
				this.#cut.delete(c.row)
				this.#gone.add(c.row)
				this.#bodies.delete(c.row)
				clearTimeout(this.#bodyTimers.get(c.row))
				this.#bodyTimers.delete(c.row)
				this.#unsaved.delete(`body:${c.row}`)
				membership = true
				continue
			}
			this.#gone.delete(c.row)
			const held = this.#values.get(c.row)
			if (!held) {
				membership = true
				if (this.#out.size && c.fields) this.#patches.set(c.row, { n: ++this.#patchN, fields: { ...this.#patches.get(c.row)?.fields, ...c.fields } })
				continue
			}
			const f = c.fields ?? {}
			for (const k of Object.keys(f)) (fields.add(k), this.#cut.get(c.row)?.delete(k))
			this.#values.set(c.row, { ...held, ...f })
			if (this.#out.size) this.#patches.set(c.row, { n: ++this.#patchN, fields: { ...this.#patches.get(c.row)?.fields, ...f } })
		}
		const filtersOn = (items: FilterItem[]): boolean => items.some((r) => ('rules' in r ? filtersOn(r.rules) : fields.has(r.field)))
		const moves = (q: PageQuery) => membership || (!!q.search && fields.size > 0) || q.sorts.some((s) => fields.has(s.field)) || filtersOn(q.filters)
		for (const e of this.#entries.values()) if (e !== this.#cur && moves(e.query)) e.at = 0
		const now = moves(this.#cur.query)
		if (now) this.#again()
		// An arrangement's groups, counts and calculations may all move: asked again, shown as it was until the answer.
		if (this.#arrange) this.#arrangeNow(this.#arrange.req, this.#arrange.key)
		this.#staleSums()
		this.#version++
		return now || !!this.#arrange
	}

	/** Asks the view state shown again, keeping its rows on screen until the answer: the windows on screen and the count. */
	#again() {
		const e = this.#cur
		if (!this.#started || e.total === null) return
		this.#gen++
		this.#ctl.abort()
		this.#ctl = new AbortController()
		this.#asking.clear()
		this.inFlight = 0
		e.at = Date.now()
		// The windows off screen go (they're asked for again when scrolled to); the ones on screen stay until their answer replaces them.
		const need = new Set(this.#needed())
		for (const p of [...e.pages.keys()]) if (!need.has(p)) e.pages.delete(p)
		void this.#ask([...need].filter((p) => e.pages.has(p) || p * this.pageSize < (e.total ?? 0)), true)
	}

	/**
	 * Asks the pages held open again (all, or `rows`'), after their row changed elsewhere. A page
	 * that comes back the same is left alone; one that differs is swapped in, with `bodyLoaded`
	 * false for a moment so an editor that read the old one draws again. A page with a save
	 * waiting is skipped (what's typed here goes over it).
	 */
	refreshBodies(rows?: string[]) {
		if (!this.#t.records) return
		for (const id of rows ?? [...this.#bodies.keys()]) {
			if (!this.#bodies.has(id) || this.#unsaved.has(`body:${id}`) || this.#bodyLoading.has(id)) continue
			this.#bodyLoading.add(id)
			const was = JSON.stringify(this.#bodies.get(id) ?? null)
			this.#t.records({ db: this.db, ids: [id], body: true }).then(
				(a) => {
					this.#bodyLoading.delete(id)
					const doc = a.bodies?.[id] ?? null
					if (this.#unsaved.has(`body:${id}`) || !this.#bodies.has(id) || JSON.stringify(doc) === was || JSON.stringify(this.#bodies.get(id) ?? null) !== was) return
					this.#bodies.delete(id)
					this.#bodyVersion++
					setTimeout(() => {
						this.#bodies.set(id, doc)
						this.#bodyVersion++
					}, 0)
				},
				() => this.#bodyLoading.delete(id),
			)
		}
	}

	/**
	 * Everything held may be out of date (a sync `reset`): the view on screen is asked again in place,
	 * the others when next shown, open rows and pages again. Resolves when the view's answer is in.
	 */
	resync(): Promise<void> {
		for (const e of this.#entries.values()) e.at = 0
		this.#staleSums()
		if (this.#arrange) this.#arrangeNow(this.#arrange.req, this.#arrange.key)
		const opened = [...this.#opened]
		this.#opened.clear()
		for (const id of opened) if (!this.#gone.has(id)) this.#loadRecord(id)
		this.refreshBodies()
		const e = this.#cur
		if (!this.#started || e.total === null) return Promise.resolve()
		this.#gen++
		this.#ctl.abort()
		this.#ctl = new AbortController()
		this.#asking.clear()
		this.inFlight = 0
		e.at = Date.now()
		const need = new Set(this.#needed())
		for (const p of [...e.pages.keys()]) if (!need.has(p)) e.pages.delete(p)
		return this.#ask([...need].filter((p) => e.pages.has(p) || p * this.pageSize < (e.total ?? 0)), true)
	}

	// ---------------------------------------------------------------------------------------------
	// Arranging (supports.group): groups, each group's first rows, calculations

	/**
	 * Asks for a view's arrangement (ArrangeRequest): one request, its answer in `arranged`. The same
	 * request again does nothing; a new one keeps the answer before on screen until its own comes.
	 */
	arrange(req: ArrangeRequest) {
		const key = arrangeKey(req)
		if (this.#arrange?.key === key) return
		this.#arrange = { key, req }
		queueMicrotask(() => {
			if (this.#arrange?.key === key) this.#arrangeNow(req, key)
		})
	}

	/** Stops arranging (the view went back to a flat table or list): nothing is asked again on a change. */
	unarrange() {
		if (!this.#arrange) return
		this.#arrange = null
		this.#arrangeGen++
		this.#arrangeCtl.abort()
	}

	#arrangeNow(r: ArrangeRequest, key: string) {
		// A window holds at most WINDOW_MAX rows (core/sql), so a longer flat arrangement asks for several, one after another.
		const spans = (n: number) => Array.from({ length: Math.max(1, Math.ceil(n / WINDOW_MAX)) }, (_, i) => ({ offset: i * WINDOW_MAX, limit: Math.min(WINDOW_MAX, n - i * WINDOW_MAX) }))
		const gen = ++this.#arrangeGen
		this.#arrangeCtl.abort()
		const ctl = (this.#arrangeCtl = new AbortController())
		this.arrangedFresh = this.arranged?.key === key && this.arrangedFresh
		const req: QueryRequest = {
			db: this.db,
			query: r.query,
			group: r.group,
			cap: this.#cap,
			count: true,
			windows: r.group ? [] : spans(r.limits?.[''] ?? r.limit),
			...(r.group ? { perGroup: { limit: r.limit, ...(r.limits ? { limits: r.limits } : {}), ...(r.skip?.length ? { skip: r.skip } : {}) } } : {}),
			...(r.summaries?.length ? { summaries: r.summaries } : {}),
		}
		const t0 = performance.now()
		const token = this.#start()
		this.inFlight++
		this.#t.query(req, ctl.signal).then(
			(a) => {
				this.inFlight = Math.max(0, this.inFlight - 1)
				if (gen !== this.#arrangeGen) return this.#end(token)
				this.#o.onTiming?.({ kind: 'query', db: a.ms, trip: performance.now() - t0, windows: Object.keys(a.groupRows ?? {}).length || 1 })
				this.error = null
				if (a.labels && Object.keys(a.labels).length) this.#o.onLabels?.(a.labels)
				const rows: Record<string, string[]> = {}
				const take = (k: string, list: PageRow[]) => {
					rows[k] = list.map((x) => x.id)
					for (const x of list) if (!this.#gone.has(x.id)) this.#windowed(token, x)
				}
				if (r.group) for (const [k, list] of Object.entries(a.groupRows ?? {})) take(k, list)
				else take('', a.windows.flatMap((w) => w.rows))
				this.#end(token)
				this.arranged = { key, total: a.total, groups: r.group ? (a.groups ?? []) : null, rows, summaries: a.summaries ?? {} }
				this.arrangedFresh = true
				this.#version++
			},
			(err) => {
				this.inFlight = Math.max(0, this.inFlight - 1)
				this.#end(token)
				if (gen !== this.#arrangeGen || ctl.signal.aborted) return
				this.error = err instanceof Error ? err.message : String(err)
			},
		)
	}

	/** Calculations shown go on showing, and are asked again when next read. */
	#staleSums() {
		this.#sumsAsked = ''
		if (this.#sums?.key) this.#sums = { ...this.#sums, key: '' }
	}

	/**
	 * A flat view's calculations (Notion's, under a table) over every row its query matches, by
	 * `field:kind`: undefined until the answer comes (asked when first read), then kept until a
	 * change or another query.
	 */
	summarize(query: PageQuery, list: { field: string; kind: string }[]): Record<string, string> | undefined {
		if (!list.length) return {}
		const key = JSON.stringify([pageQueryKey(query), list])
		const have = this.#sums
		if (this.#sumsAsked !== key)
			untrack(() => {
				this.#sumsAsked = key
				this.#t.query({ db: this.db, query, count: true, windows: [], labels: false, summaries: list }, new AbortController().signal).then(
					(a) => {
						if (this.#sumsAsked === key) this.#sums = { key, value: a.summaries ?? {} }
					},
					() => {},
				)
			})
		return have?.key === key ? have.value : have?.value
	}

	/** Windows held for the view state shown (tests, a status line). */
	get held(): number[] {
		void this.#version
		return [...this.#cur.pages.keys()].sort((a, b) => a - b)
	}

	/** View states remembered (tests). */
	get remembered(): number {
		return this.#entries.size
	}

	/** Rows whose values are held (tests: memory stays the size of what's held). */
	get valuesHeld(): number {
		return this.#values.size
	}
}
