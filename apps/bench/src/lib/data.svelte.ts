import { MemorySource, persistedViews, ViewAddress, type MemoryRow, type PersistedViews } from '@parasolui/views'
import { formatValue, setRefResolver, type Field, type RefPeek } from '@parasolui/views/core'
import { knownEmbedUrl, setEmbeds, setMentionSource, setPlayback, type MentionHit } from '@parasolui/editor'
import type { Item } from '@parasolui/ui/actions'
import { choicesOf, COLLECTIONS, PAGES, byKey, byKind, type Collection, type Page, type Section } from './schema'
import { bookParagraphs, dataProblem, fileProblems, filesOf, pageTextFile, parseRows, playlistCovers, resolvePictures, type Index, type Manifest } from './bench-files'
import { backLinks } from './relations'
import { bodyOf, heading, LOADING_TEXT, para, type Node, type PageState } from './page'

export const DATA: string = typeof __BENCH_DATA__ === 'string' ? __BENCH_DATA__ : './data'


/** The most rows a link search and an @-mention search list. */
const LINK_RESULTS = 50
const MENTION_RESULTS = 30
/** A hover card's line and its text, cut to these lengths. */
const PEEK_LINE = 80
const PEEK_TEXT = 240

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text)

/** A page-text file that failed is fetched again when its page opens this long after: drawing the failure doesn't refetch it. */
const TEXT_RETRY_MS = 2000

export class BenchSource extends MemorySource {
	readonly collection: Collection
	readonly store: Store
	constructor(store: Store, c: Collection, fields: Field[], rows: MemoryRow[]) {
		super(fields, rows)
		this.store = store
		this.collection = c
		this.can = { edit: false, moveRows: false, editFields: false, undo: false, addRow: false }
		this.removeRows = undefined as never
	}
	#byId: Map<string, MemoryRow> | null = null
	#byIdOf: MemoryRow[] | null = null
	#texts = new Set<string>()
	#pages = new Set<string>()
	/** Rows whose page said what it links to hadn't loaded: their page is made again once it has. */
	waiting = new Set<string>()
	/** The row's data, not its cells: a film's `video` isn't a field it shows. */
	values(row: string): Record<string, unknown> {
		if (this.#byIdOf !== this.data) {
			this.#byId = new Map(this.data.map((r) => [r.id, r]))
			this.#byIdOf = this.data
		}
		return this.#byId!.get(row)?.values ?? {}
	}
	/** The row's page as it stands now: its values, its page text when in, and what is still loading. */
	page(row: string): Node | null {
		const c = this.collection
		const store = this.store
		const values = this.values(row)
		const text = store.textOf(c, row)
		const state: PageState = { textPending: text === undefined && store.hasPageText(c), textFailed: store.textProblem(c, row), ...store.linkState(c, values) }
		if (state.quakes || state.unloaded) this.waiting.add(row)
		return bodyOf(c, (f) => values[f] ?? text?.[f], state)
	}
	override body(row: string) {
		const c = this.collection
		if (this.store.textRetryable(c, row)) void this.#loadPage(row, true)
		const own = super.body(row)
		if (own) return own
		const doc = this.page(row)
		if (this.store.hasPageText(c) && this.store.textOf(c, row) === undefined) void this.#loadPage(row)
		else this.#loadBook(row, doc)
		return doc
	}
	async #loadPage(row: string, again = false) {
		if (this.#pages.has(row) && !again) return
		this.#pages.add(row)
		const wait = this.store.pageText(this.collection, row, again)
		if (again) {
			// Not while the page is being drawn: say it's loading once this call has returned.
			await Promise.resolve()
			this.setBody(row, this.page(row))
		}
		await wait
		const doc = this.page(row)
		if (doc) this.setBody(row, doc)
		this.#loadBook(row, doc)
	}
	#loadBook(row: string, doc: Node | null) {
		const text = (this.values(row).text as { src?: string } | null)?.src
		if (doc && text && this.collection.key === 'books') void this.#loadText(row, text, doc)
	}
	async #loadText(row: string, src: string, doc: Node) {
		if (this.#texts.has(row)) return
		this.#texts.add(row)
		const before = (doc.content ?? []).filter((n) => n.content?.[0]?.text !== LOADING_TEXT && n.content?.length)
		let rest: Node[]
		try {
			const res = await fetch(src)
			if (!res.ok) throw new Error(String(res.status))
			const paras = bookParagraphs(await res.text())
			rest = [heading('Full text'), ...paras.flatMap(para)]
		} catch (e) {
			rest = para(`Couldn’t load the full text (${(e as Error).message}).`)
		}
		this.setBody(row, { type: 'doc', content: [...before, ...rest] })
	}
}

function fieldsFor(c: Collection, rows: MemoryRow[]): Field[] {
	return c.fields.map((f) => (f.type === 'choice' || f.type === 'multi' ? { ...f, options: choicesOf(rows, f) } : f))
}

const kindOf = (id: string) => id.slice(0, id.indexOf(':'))
const rowOf = (id: string) => id.slice(id.indexOf(':') + 1)

export type Timing = { key: string; fetched: number; ready: number; rows: number; bytes: number }

export class Store {
	manifest = $state.raw<Manifest | null>(null)
	index = $state.raw<Index | null>(null)
	sources = $state.raw<Record<string, BenchSource>>({})
	pages = $state.raw<Record<string, BenchSource>>({})
	loaded = $state(0)
	failed = $state<string | null>(null)
	problems = $state<string[]>([])
	/** Collections that couldn't be loaded, with why: `retry` tries them again. */
	unavailable = $state.raw<Record<string, string>>({})
	ready = $state(false)
	section: Section | null = null
	timings: Timing[] = []
	names = new Map<string, Map<string, string>>()
	views = {} as Record<string, PersistedViews>
	addresses = {} as Record<string, ViewAddress>
	thumbs = new Map<string, string>()
	/** Bumps as page text comes in, so a hover card waiting for its text shows it. */
	textLoaded = $state(0)
	#loading = new Map<string, Promise<void>>()
	#entries = new Map<string, Manifest['entries'][number]>()
	#started = false
	/** Each loaded collection's rows, with the links worked out from other collections (relations.ts). */
	#rows = new Map<string, MemoryRow[]>()
	/** Each row's place in its collection, for a collection with page text: which file holds its text. */
	#pos = new Map<string, Map<string, number>>()
	#settled = new Set<string>()
	#textFiles = new Map<string, Promise<void>>()
	#textIn = new Set<string>()
	#textFailed = new Map<string, { message: string; at: number }>()
	#text = new Map<string, Record<string, unknown>>()

	constructor() {
		for (const p of PAGES) {
			const c = byKey.get(p.collection)!
			this.views[p.slug] = persistedViews(`parasol-bench:views:${p.slug}`, () => this.pages[p.slug]?.fields ?? c.fields, () => p.starters(c.fields))
			this.addresses[p.slug] = new ViewAddress(`#/${p.slug}`, this.views[p.slug])
		}
	}

	get present(): Page[] {
		return this.index ? PAGES.filter((p) => p.collection in this.index!.files) : []
	}

	/** index.json's count stands in until the file is in, but only for a page showing all of it. */
	count(p: Page): number | undefined {
		return this.pages[p.slug]?.rows.length ?? (p.only ? undefined : this.index?.counts[p.collection])
	}

	async load() {
		if (this.#started) return
		this.#started = true
		try {
			const json = async (file: string) => {
				const res = await fetch(`${DATA}/${file}`)
				if (!res.ok) throw new Error(`${file}: ${res.status}`)
				return res.json()
			}
			const [m, i] = await Promise.all([json('manifest.json'), json('index.json')])
			const problem = dataProblem(m, i)
			if (problem) throw new Error(problem)
			this.#entries = new Map((m as Manifest).entries.map((e) => [e.path, e]))
			this.index = i as Index
			this.manifest = m as Manifest
		} catch (e) {
			this.failed = `Couldn’t read the bench data at ${DATA}: ${(e as Error).message}`
			return
		}
		const small = COLLECTIONS.filter((c) => !c.big && c.key in this.index!.files)
		const all = new Map<string, MemoryRow[]>()
		await Promise.all(
			small.map(async (c) => {
				const rows = await this.#fetch(c)
				if (rows) all.set(c.key, rows)
			}),
		)
		this.#arrived(all)
		this.ready = true
	}

	/** Collections just fetched: their links worked out both ways, then shown. */
	#arrived(all: Map<string, MemoryRow[]>) {
		if (!all.size) return
		for (const [key, rows] of all) this.#rows.set(key, rows)
		this.#relink(new Set(all.keys()))
		const [videos, playlists] = [this.#rows.get('videos'), this.#rows.get('playlists')]
		if (videos && playlists && (all.has('videos') || all.has('playlists'))) playlistCovers(playlists, videos)
		this.#add([...all].map(([key, rows]) => [byKey.get(key)!, rows]))
	}

	/** Fetches again each collection that couldn't be loaded. */
	async retry() {
		const keys = Object.keys(this.unavailable)
		this.unavailable = {}
		const small = new Map<string, MemoryRow[]>()
		await Promise.all(
			keys.map(async (key) => {
				const c = byKey.get(key)!
				if (c.big) {
					this.#loading.delete(key)
					this.#settled.delete(key)
					return this.#need(key)
				}
				const rows = await this.#fetch(c)
				if (rows) small.set(key, rows)
			}),
		)
		this.#arrived(small)
		this.#unwait()
	}

	/** Fetches a page's big collection, and the ones it links to (`also`), when it first opens. */
	need(p: Page): Promise<void> {
		const c = byKey.get(p.collection)
		return Promise.all([...(c?.big ? [c.key] : []), ...(p.also ?? [])].map((key) => this.#need(key))).then(() => {})
	}

	#need(key: string): Promise<void> {
		const c = byKey.get(key)
		if (!c?.big || !this.index || !(c.key in this.index.files)) return Promise.resolve()
		let wait = this.#loading.get(c.key)
		if (!wait) {
			wait = this.#fetch(c).then((rows) => {
				if (rows) this.#arrived(new Map([[c.key, rows]]))
				this.#settled.add(c.key)
				this.#unwait()
			})
			this.#loading.set(c.key, wait)
			this.#unwait()
		}
		return wait
	}

	/** Whether a big collection is on its way (asked for, not in yet). */
	isLoading(key: string): boolean {
		return this.#loading.has(key) && !this.#settled.has(key)
	}

	/** What a row's page can't show yet because what links to it hasn't loaded, or couldn't be. */
	linkState(c: Collection, values: Record<string, unknown>): Pick<PageState, 'quakes' | 'unloaded'> {
		const state: Pick<PageState, 'quakes' | 'unloaded'> = {}
		if (c.key === 'places' && values.earthquakes === undefined && this.index?.files.earthquakes) {
			state.quakes = 'earthquakes' in this.unavailable ? 'failed' : this.isLoading('earthquakes') ? 'loading' : 'not loaded'
		}
		const from = new Set((this.index?.relations ?? []).filter((r) => r.b === c.key && r.a in this.unavailable && r.a !== 'earthquakes').map((r) => r.a))
		if (from.size) state.unloaded = [...from]
		return state
	}

	/**
	 * Works out the other side of each relation `fresh` takes part in (bench v2 stores one side).
	 * Rows just fetched get the links in place; rows already showing are replaced, so their views redraw.
	 */
	#relink(fresh: Set<string>) {
		const relations = this.index?.relations
		if (!relations?.length) return
		for (const [key, byRow] of backLinks(this.#rows, relations, this.index!.kinds ?? {}, fresh)) {
			const rows = this.#rows.get(key)!
			if (fresh.has(key)) {
				for (const r of rows) {
					const links = byRow.get(r.id)
					if (links) Object.assign(r.values, links)
				}
				continue
			}
			const next = rows.map((r) => {
				const links = byRow.get(r.id)
				return links ? { id: r.id, values: { ...r.values, ...links } } : r
			})
			this.#rows.set(key, next)
			const s = this.sources[key]
			if (!s) continue
			s.data = next
			for (const p of PAGES) {
				const shown = this.pages[p.slug]
				if (p.collection === key && shown && shown !== s) shown.data = p.only ? next.filter((r) => p.only!(r.values)) : next
			}
		}
	}

	/** Pages that said their earthquakes hadn't loaded say what they know now. */
	#unwait() {
		for (const s of new Set([...Object.values(this.sources), ...Object.values(this.pages)])) {
			for (const row of [...s.waiting]) {
				s.waiting.delete(row)
				s.setBody(row, s.page(row) ?? { type: 'doc', content: [{ type: 'paragraph' }] })
			}
		}
	}

	hasPageText(c: Collection): boolean {
		return !!this.index?.files[c.key]?.pageText
	}

	#textFile(c: Collection, row: string): string | undefined {
		const t = this.index?.files[c.key]?.pageText
		const at = this.#pos.get(c.key)?.get(row)
		return t && at != null ? pageTextFile(t, at) : undefined
	}

	/** A row's page text: undefined while it isn't in, null when it has none (or none could be fetched). */
	textOf(c: Collection, row: string): Record<string, unknown> | null | undefined {
		void this.textLoaded
		const file = this.#textFile(c, row)
		if (!file) return null
		if (!this.#textIn.has(file)) return undefined
		return this.#text.get(`${c.key}\u0000${row}`) ?? null
	}

	textProblem(c: Collection, row: string): string | undefined {
		const file = this.#textFile(c, row)
		return file ? this.#textFailed.get(file)?.message : undefined
	}

	/** Whether a row's page text failed long enough ago to fetch it again as the page opens. */
	textRetryable(c: Collection, row: string): boolean {
		const file = this.#textFile(c, row)
		const failed = file ? this.#textFailed.get(file) : undefined
		return !!failed && performance.now() - failed.at >= TEXT_RETRY_MS
	}

	/** Fetches the file holding a row's page text, once (`again`: once more, if it failed), with the rows it shares the file with. */
	pageText(c: Collection, row: string, again = false): Promise<void> {
		const file = this.#textFile(c, row)
		if (!file) return Promise.resolve()
		if (again && this.#textFailed.has(file)) {
			this.#textFailed.delete(file)
			this.#textIn.delete(file)
			this.#textFiles.delete(file)
		}
		let wait = this.#textFiles.get(file)
		if (!wait) this.#textFiles.set(file, (wait = this.#fetchText(c, file)))
		return wait
	}

	async #fetchText(c: Collection, file: string) {
		try {
			const res = await fetch(`${DATA}/${file}`)
			if (!res.ok) throw new Error(String(res.status))
			const bytes = await res.arrayBuffer()
			const wrong = await fileProblems(file, this.#entries.get(file), bytes)
			if (wrong.length) this.problems = [...this.problems, ...wrong]
			const data = JSON.parse(new TextDecoder().decode(bytes)) as { rows?: Record<string, Record<string, unknown>> }
			for (const [id, values] of Object.entries(data.rows ?? {})) {
				c.prepare?.(values)
				this.#text.set(`${c.key}\u0000${id}`, values)
			}
		} catch (e) {
			this.#textFailed.set(file, { message: (e as Error).message, at: performance.now() })
		}
		this.#textIn.add(file)
		this.textLoaded++
	}

	#add(list: [Collection, MemoryRow[]][]) {
		const sources = { ...this.sources }
		const pages = { ...this.pages }
		for (const [c, rows] of list) {
			const fields = fieldsFor(c, rows)
			sources[c.key] = this.#make(c, fields, rows)
			for (const p of PAGES) {
				if (p.collection !== c.key) continue
				pages[p.slug] = p.only ? new BenchSource(this, c, fields, rows.filter((r) => p.only!(r.values))) : sources[c.key]
			}
		}
		this.sources = sources
		this.pages = pages
		this.loaded++
	}

	async #fetch(c: Collection): Promise<MemoryRow[] | null> {
		const t0 = performance.now()
		try {
			let size = 0
			const parts = await Promise.all(
				filesOf(this.index!, c.key).map(async (file) => {
					const res = await fetch(`${DATA}/${file}`)
					if (!res.ok) throw new Error(`${file}: ${res.status}`)
					const bytes = await res.arrayBuffer()
					size += bytes.byteLength
					const wrong = await fileProblems(file, this.#entries.get(file), bytes)
					if (wrong.length) this.problems = [...this.problems, ...wrong]
					return parseRows(file, new TextDecoder().decode(bytes))
				}),
			)
			const rows = parts.length === 1 ? parts[0] : parts.flat()
			const want = this.index!.counts[c.key]
			if (want !== rows.length) this.problems = [...this.problems, `${c.key}: ${rows.length.toLocaleString()} rows, index.json says ${want.toLocaleString()}`]
			if (c.prepare) for (const r of rows) c.prepare(r.values)
			resolvePictures(c, rows, DATA)
			if (this.index!.files[c.key]?.pageText) this.#pos.set(c.key, new Map(rows.map((r, i) => [r.id, i])))
			this.timings.push({ key: c.key, fetched: t0, ready: performance.now(), rows: rows.length, bytes: size })
			return rows
		} catch (e) {
			this.unavailable = { ...this.unavailable, [c.key]: (e as Error).message }
			return null
		}
	}

	#make(c: Collection, fields: Field[], rows: MemoryRow[]): BenchSource {
		const names = new Map<string, string>()
		for (const r of rows) names.set(r.id, String(r.values.name ?? r.id))
		this.names.set(c.kind, names)
		if (c.key === 'videos') {
			for (const r of rows) {
				const yt = r.values.youtubeId
				const pic = r.values.thumbnail as { src?: string; thumb?: string } | null
				const src = pic?.src
				if (typeof yt === 'string' && src) this.thumbs.set(yt, src)
			}
		}
		return new BenchSource(this, c, fields, rows)
	}

	/** A link's hover card: a few of its fields, and its text (fetched first when it's page text). */
	peek(id: string): RefPeek | null {
		const c = byKind.get(kindOf(id))
		const s = c && this.sources[c.key]
		if (!c || !s) return null
		const row = rowOf(id)
		const byId = new Map(s.fields.map((f) => [f.id, f]))
		const lines = c.peek.flatMap((fid) => {
			const f = byId.get(fid)
			if (!f) return []
			const text = formatValue(s.cell(row, fid).value, f, s.kinds)
			return text ? [{ name: f.name, value: clip(text, PEEK_LINE) }] : []
		})
		let about: unknown = c.about ? s.values(row)[c.about] : undefined
		if (c.about && about == null && this.hasPageText(c)) {
			const text = this.textOf(c, row)
			if (text === undefined) void this.pageText(c, row)
			about = text?.[c.about]
		}
		return { kind: c.label, lines, text: typeof about === 'string' ? clip(about, PEEK_TEXT) : undefined }
	}

	nameOf(id: string): string | null {
		return this.names.get(kindOf(id))?.get(rowOf(id)) ?? null
	}

	/** A link opens in the section on screen when a page there has the row (Seurat from an artwork opens in Artists). */
	pageOf(id: string): Page | null {
		const c = byKind.get(kindOf(id))
		if (!c) return null
		const row = rowOf(id)
		const list = PAGES.filter((p) => p.collection === c.key)
		const has = (p: Page) => !p.only || !!this.pages[p.slug]?.rows.includes(row)
		return list.find((p) => p.section === this.section && has(p)) ?? list.find(has) ?? list[0] ?? null
	}

	hrefOf(id: string): string | null {
		const p = this.pageOf(id)
		return p ? this.addresses[p.slug].hrefOf(this.views[p.slug].current, rowOf(id)) : null
	}
	open = (id: string) => {
		const href = this.hrefOf(id)
		if (href) location.hash = href
	}

	finds(): Item[] {
		void this.loaded
		const out: Item[] = []
		for (const c of COLLECTIONS) {
			if (c.join) continue
			for (const [row, label] of this.names.get(c.kind) ?? []) out.push({ id: `${c.kind}:${row}`, label, group: c.label, icon: c.icon, run: () => this.open(`${c.kind}:${row}`) })
		}
		return out
	}
}

export const store = new Store()

setRefResolver({
	resolve(id) {
		void store.loaded
		const c = byKind.get(kindOf(id))
		if (!c) return null
		const names = store.names.get(c.kind)
		if (!names) return { name: rowOf(id), kind: c.kind }
		const name = names.get(rowOf(id))
		return name == null ? null : { name, kind: c.kind }
	},
	open: (id) => store.open(id),
	search(query, kinds) {
		const q = query.trim().toLowerCase()
		const out: { id: string; name: string; kind: string }[] = []
		for (const c of COLLECTIONS) {
			if (kinds?.length && !kinds.includes(c.kind)) continue
			for (const [row, name] of store.names.get(c.kind) ?? []) {
				if (q && !name.toLowerCase().includes(q)) continue
				out.push({ id: `${c.kind}:${row}`, name, kind: c.kind })
				if (out.length >= LINK_RESULTS) return out
			}
		}
		return out
	},
	groupList(kinds) {
		const out: string[] = []
		for (const k of kinds ?? []) for (const row of store.names.get(k)?.keys() ?? []) out.push(`${k}:${row}`)
		return out
	},
	kindInfo(kind) {
		const c = byKind.get(kind)
		return c ? { label: c.label, icon: c.icon } : null
	},
	peek: (id) => store.peek(id),
})

setMentionSource({
	search(query: string): MentionHit[] {
		const q = query.trim().toLowerCase()
		const out: MentionHit[] = []
		for (const c of COLLECTIONS) {
			if (c.join) continue
			for (const [row, name] of store.names.get(c.kind) ?? []) {
				if (q && !name.toLowerCase().includes(q)) continue
				out.push({ id: `${c.kind}:${row}`, label: name, group: c.label, icon: c.icon })
				if (out.length >= MENTION_RESULTS) return out
			}
		}
		return out
	},
	get(id) {
		const c = byKind.get(kindOf(id))
		const name = store.nameOf(id)
		return c && name != null ? { label: name, icon: c.icon, tip: c.label } : null
	},
	open: (id) => store.open(id),
})

/** YouTube's player loads only when a video is played: until then its card shows the thumbnail. */
const youtubeId = (href: string) => /(?:v=|youtu\.be\/|embed\/)([\w-]{11})/.exec(href)?.[1] ?? null
setEmbeds({
	player: (href) => knownEmbedUrl(href),
	card: (href) => {
		const id = youtubeId(href)
		return id ? { poster: store.thumbs.get(id) ?? null, provider: 'YouTube' } : null
	},
})
setPlayback({ pauseOffscreen: true, unloadEmbedsAfter: 60_000 })

