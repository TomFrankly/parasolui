import { persistedViews, ViewAddress, type MemoryRow, type PersistedViews } from '@parasolui/views'
import { formatValue, setRefResolver, type Field, type RefPeek } from '@parasolui/views/core'
import { knownEmbedUrl, setEmbeds, setMentionSource, setPlayback, type MentionHit } from '@parasolui/editor'
import type { Item } from '@parasolui/ui/actions'
import { choicesOf, COLLECTIONS, PAGES, byKey, byKind, type Collection, type Page, type Section } from './schema'
import { dataProblem, loadRows, playlistCovers, type Index, type Manifest } from './bench-files'
import { backLinks } from './relations'
import { PLAYBACK, videoCard, videoStills, type PageState } from './page'
import { PageSource } from './page-source'
import { PageTexts } from './page-text.svelte'

export const DATA: string = typeof __BENCH_DATA__ === 'string' ? __BENCH_DATA__ : './data'
/** Where the data's pictures and texts come from: the data's own folder unless a version reuses an earlier one's media. */
export const MEDIA: string = typeof __BENCH_MEDIA__ === 'string' ? __BENCH_MEDIA__ : DATA


/** The most rows a link search and an @-mention search list. */
const LINK_RESULTS = 50
const MENTION_RESULTS = 30
/** A hover card's line and its text, cut to these lengths. */
const PEEK_LINE = 80
const PEEK_TEXT = 240
/** How long a load waits for a frame before it goes on without one. */
const HIDDEN_TAB_MS = 500

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text)

/** A bench collection's rows, with pages (page-source.ts), read through the Store's page text and links. */
export class BenchSource extends PageSource {
	readonly store: Store
	constructor(store: Store, c: Collection, fields: Field[], rows: MemoryRow[]) {
		super(store.texts, c, fields, rows, (c, values) => store.linkState(c, values))
		this.store = store
	}
}

function fieldsFor(c: Collection, rows: MemoryRow[]): Field[] {
	return c.fields.map((f) => (f.type === 'choice' || f.type === 'multi' ? { ...f, options: choicesOf(rows, f) } : f))
}

/** After the next frame is drawn, or soon in a tab nobody sees, which draws none. */
const drawn = () =>
	new Promise<void>((done) => {
		requestAnimationFrame(() => setTimeout(done))
		setTimeout(done, HIDDEN_TAB_MS)
	})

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
	#loading = new Map<string, Promise<void>>()
	#entries = new Map<string, Manifest['entries'][number]>()
	#started = false
	/** Each loaded collection's rows, with the links worked out from other collections (relations.ts). */
	#rows = new Map<string, MemoryRow[]>()
	#settled = new Set<string>()
	/** Rows' page text, fetched as their pages and hover cards ask. */
	texts = new PageTexts(DATA, () => this.index, { entries: () => this.#entries, problem: (p) => (this.problems = [...this.problems, p]) })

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

	/**
	 * Loads every small collection. With `first`, the page on screen, its collection and those it
	 * shares links with come before the rest, so its rows show without waiting for data they don't use.
	 */
	async load(first?: () => Page) {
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
		const fetchAll = (list: Collection[]) =>
			Promise.all(
				list.map(async (c) => {
					const rows = await this.#fetch(c)
					if (rows) all.set(c.key, rows)
				}),
			)
		const key = first?.().collection
		const near = key ? this.#linkedTo(key) : null
		const later = near ? small.filter((c) => !near.has(c.key)) : []
		if (key && near && later.length) {
			await fetchAll(small.filter((c) => near.has(c.key)))
			// Only the page's own collection shows: the others still miss links from the rest, so they go on loading.
			for (const [k, rows] of all) this.#known(byKey.get(k)!, rows)
			const own = all.get(key)
			if (own) {
				all.delete(key)
				this.#arrived(new Map([[key, own]]), all)
			} else this.loaded++
			await drawn()
			await fetchAll(later)
			this.#arrived(all, undefined, own ? key : undefined)
		} else {
			await fetchAll(small)
			this.#arrived(all)
		}
		this.ready = true
		const asked = this.#asked
		this.#asked = null
		if (asked && asked.from === location.hash) this.open(asked.id)
	}

	/** A collection and those it shares a relation with; null when index.json lists no relations (each side is in the rows). */
	#linkedTo(key: string): Set<string> | null {
		const relations = this.index?.relations
		if (!relations?.length) return null
		const near = new Set([key])
		for (const r of relations) {
			if (r.a === key) near.add(r.b)
			if (r.b === key) near.add(r.a)
		}
		const kinds = new Set(byKey.get(key)?.fields.flatMap((f) => f.refKinds ?? []))
		for (const c of COLLECTIONS) if (kinds.has(c.kind)) near.add(c.key)
		return near
	}

	/**
	 * Collections just fetched: their links worked out both ways, then shown. `near` are in too but
	 * not shown yet: they only give `all` its links. `linked` has all of its links already.
	 */
	#arrived(all: Map<string, MemoryRow[]>, near?: Map<string, MemoryRow[]>, linked?: string) {
		if (!all.size) return
		for (const [key, rows] of [...(near ?? []), ...all]) this.#rows.set(key, rows)
		this.#relink(new Set(all.keys()), (b) => (near ? all.has(b) : b !== linked))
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
	#relink(fresh: Set<string>, wants: (b: string) => boolean) {
		const relations = this.index?.relations?.filter((r) => wants(r.b))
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
		return this.texts.has(c)
	}

	/** A row's page text: undefined while it isn't in, null when it has none (or none could be fetched). */
	textOf(c: Collection, row: string): Record<string, unknown> | null | undefined {
		return this.texts.of(c, row)
	}

	/** Fetches the file holding a row's page text (page-text.svelte.ts). */
	pageText(c: Collection, row: string, again = false): Promise<void> {
		return this.texts.fetch(c, row, again)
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
			const { rows, bytes: size } = await loadRows(DATA, this.index!, c, { media: MEDIA, entries: this.#entries, problem: (p) => (this.problems = [...this.problems, p]) })
			this.texts.place(c, rows)
			this.timings.push({ key: c.key, fetched: t0, ready: performance.now(), rows: rows.length, bytes: size })
			return rows
		} catch (e) {
			this.unavailable = { ...this.unavailable, [c.key]: (e as Error).message }
			return null
		}
	}

	/** What other pages show of a collection's rows: their names, and videos' stills. */
	#known(c: Collection, rows: MemoryRow[]) {
		const names = new Map<string, string>()
		for (const r of rows) names.set(r.id, String(r.values.name ?? r.id))
		this.names.set(c.kind, names)
		if (c.key === 'videos') videoStills(rows, this.thumbs)
	}

	#make(c: Collection, fields: Field[], rows: MemoryRow[]): BenchSource {
		if (!this.names.has(c.kind)) this.#known(c, rows)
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
	/** A link opened while collections are still coming in, and where it was opened. */
	#asked: { id: string; from: string } | null = null
	open = (id: string): void => {
		// Which page has the row isn't known until its links are.
		if (this.#started && !this.ready) {
			this.#asked = { id, from: location.hash }
			// Gone to another page meanwhile: not wanted any more, back on this one either.
			addEventListener('hashchange', () => (this.#asked = null), { once: true })
			return
		}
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
		const whole: { id: string; name: string; kind: string }[] = []
		const out: typeof whole = []
		for (const c of COLLECTIONS) {
			if (kinds?.length && !kinds.includes(c.kind)) continue
			for (const [row, name] of store.names.get(c.kind) ?? []) {
				const n = name.toLowerCase()
				if (q && n === q) whole.push({ id: `${c.kind}:${row}`, name, kind: c.kind })
				else if (out.length < LINK_RESULTS && n.includes(q)) out.push({ id: `${c.kind}:${row}`, name, kind: c.kind })
			}
		}
		// Everything of just this name, however many: a typed name links only when one thing has it.
		return [...whole, ...out.slice(0, Math.max(0, LINK_RESULTS - whole.length))]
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
setEmbeds({ player: (href) => knownEmbedUrl(href), card: videoCard(store.thumbs) })
setPlayback(PLAYBACK)
