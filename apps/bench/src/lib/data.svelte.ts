/**
 * Parasol Bench's data: every collection as a MemorySource, read from the bench data at `DATA`
 * (the dev server serves `BENCH_DATA_URL` there, scripts/bench-data.mjs), plus the one ref resolver
 * and mention source that name, peek and open a row of any collection.
 *
 * At start it reads manifest.json, then every collection but the big ones (Earthquakes) at once, and
 * makes their sources together so each link shows on both sides (links.ts). A big one loads when a
 * page showing it first opens. A page that shows part of a collection (Artists) gets a source of
 * just those rows. Each file is checked against the manifest as it arrives: a mismatch is listed in
 * `problems`, and the app says so.
 */
import { MemorySource, persistedViews, ViewAddress, type MemoryRow, type PersistedViews } from '@parasolui/views'
import { formatValue, setRefResolver, type Field, type RefPeek } from '@parasolui/views/core'
import { knownEmbedUrl, setEmbeds, setMentionSource, setPlayback, type MentionHit } from '@parasolui/editor'
import type { Item } from '@parasolui/ui/actions'
import { choicesOf, COLLECTIONS, PAGES, byKey, byKind, type Collection, type Page, type Section } from './schema'
import { fileProblems, linkBothWays, manifestProblem, parseRows, resolvePictures, type Manifest } from './links'

/** Where the bench data is: the dev server's `/data`, or `BENCH_DATA_URL` when it's an address. */
export const DATA: string = typeof __BENCH_DATA__ === 'string' ? __BENCH_DATA__ : './data'

type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string }
const para = (text: unknown): Node[] => (typeof text === 'string' && text.trim() ? [{ type: 'paragraph', content: [{ type: 'text', text }] }] : [])

/** A row's page: a video's player (YouTube's loads only on play, a film's is a file) and the row's text, else none. */
export function bodyOf(c: Collection, v: (field: string) => unknown): Node | null {
	const blocks: Node[] = []
	const name = String(v('name') ?? '')
	if (c.key === 'youtube') {
		const yt = v('youtube')
		if (typeof yt === 'string' && yt) blocks.push({ type: 'embed', attrs: { href: `https://www.youtube.com/watch?v=${yt}`, title: name } })
	}
	if (c.key === 'films') {
		const file = v('file')
		const poster = v('poster')
		const still = typeof poster === 'string' ? poster : (poster as { src?: string } | null)?.src
		if (typeof file === 'string' && file) blocks.push({ type: 'video', attrs: { src: file, poster: still ?? null, title: name } })
	}
	if (c.about) blocks.push(...para(v(c.about)))
	return blocks.length ? { type: 'doc', content: [...blocks, { type: 'paragraph' }] } : null
}

/** A collection's rows: the bench data, so nothing is typed, added, moved or deleted. */
export class BenchSource extends MemorySource {
	readonly collection: Collection
	constructor(c: Collection, fields: Field[], rows: MemoryRow[]) {
		super(fields, rows)
		this.collection = c
		this.can = { edit: false, moveRows: false, editFields: false, undo: false, addRow: false }
		Object.defineProperty(this, 'removeRows', { value: undefined })
	}
	override body(row: string) {
		return super.body(row) ?? bodyOf(this.collection, (f) => this.cell(row, f).value)
	}
}

/** A collection's fields with its choices' options read from its rows. */
function fieldsFor(c: Collection, rows: MemoryRow[]): Field[] {
	return c.fields.map(({ back: _, ...f }) => (f.type === 'choice' || f.type === 'multi' ? { ...f, options: choicesOf(rows, f) } : f))
}

const kindOf = (id: string) => id.slice(0, id.indexOf(':'))
const rowOf = (id: string) => id.slice(id.indexOf(':') + 1)

export type Timing = { key: string; fetched: number; ready: number; rows: number; bytes: number }

class Store {
	manifest = $state.raw<Manifest | null>(null)
	/** Each collection's source once its file is in, by collection key. */
	sources = $state.raw<Record<string, BenchSource>>({})
	/** Each page's source: its collection's, or the part of it the page shows. By page slug. */
	pages = $state.raw<Record<string, BenchSource>>({})
	/** Bumps as collections arrive, so refs to them get their names. */
	loaded = $state(0)
	/** Why the data can't be read at all. */
	failed = $state<string | null>(null)
	/** Where the data differs from its manifest. */
	problems = $state<string[]>([])
	/** Whether the collections fetched at start are all in. */
	ready = $state(false)
	/** The section on screen: a link opens in its pages when one there has the row. */
	section: Section | null = null
	timings: Timing[] = []
	names = new Map<string, Map<string, string>>()
	views = {} as Record<string, PersistedViews>
	addresses = {} as Record<string, ViewAddress>
	/** YouTube ids' thumbnails, for the embeds' cards. */
	thumbs = new Map<string, string>()
	#loading = new Map<string, Promise<void>>()
	#started = false

	constructor() {
		for (const p of PAGES) {
			const c = byKey.get(p.collection)!
			this.views[p.slug] = persistedViews(`parasol-bench:views:${p.slug}`, () => this.pages[p.slug]?.fields ?? c.fields, () => p.starters(c.fields))
			this.addresses[p.slug] = new ViewAddress(`#/${p.slug}`, this.views[p.slug])
		}
	}

	/** The pages whose collection the data has, in the schema's order. */
	get present(): Page[] {
		const m = this.manifest
		return m ? PAGES.filter((p) => p.collection in m.collections) : []
	}

	/** A page's row count: its source's once in, else the manifest's (for a page showing all its collection). */
	count(p: Page): number | undefined {
		return this.pages[p.slug]?.rows.length ?? (p.only ? undefined : this.manifest?.collections[p.collection]?.rows)
	}

	/** Reads the manifest, then every collection but the big ones, and makes their sources together. */
	async load() {
		if (this.#started) return
		this.#started = true
		try {
			const res = await fetch(`${DATA}/manifest.json`)
			if (!res.ok) throw new Error(`manifest.json: ${res.status}`)
			const m = (await res.json()) as Manifest
			const problem = manifestProblem(m)
			if (problem) throw new Error(problem)
			this.manifest = m
		} catch (e) {
			this.failed = `Couldn’t read the bench data at ${DATA}: ${(e as Error).message}`
			return
		}
		const small = COLLECTIONS.filter((c) => !c.big && c.key in this.manifest!.collections)
		const all = new Map<string, MemoryRow[]>()
		await Promise.all(
			small.map(async (c) => {
				const rows = await this.#fetch(c)
				if (rows) all.set(c.key, rows)
			}),
		)
		linkBothWays(COLLECTIONS, all)
		this.#add([...all].map(([key, rows]) => [byKey.get(key)!, rows]))
		this.ready = true
	}

	/** Loads a page's big collection now (the others are in once `ready`). */
	need(p: Page): Promise<void> {
		const c = byKey.get(p.collection)
		if (!c?.big || !this.manifest || !(c.key in this.manifest.collections)) return Promise.resolve()
		let wait = this.#loading.get(c.key)
		if (!wait) {
			wait = this.#fetch(c).then((rows) => {
				if (rows) this.#add([[c, rows]])
			})
			this.#loading.set(c.key, wait)
		}
		return wait
	}

	/** Makes these collections' sources, and their pages'. */
	#add(list: [Collection, MemoryRow[]][]) {
		const sources = { ...this.sources }
		const pages = { ...this.pages }
		for (const [c, rows] of list) {
			const fields = fieldsFor(c, rows)
			sources[c.key] = this.#make(c, fields, rows)
			for (const p of PAGES) {
				if (p.collection !== c.key) continue
				pages[p.slug] = p.only ? new BenchSource(c, fields, rows.filter((r) => p.only!(r.values))) : sources[c.key]
			}
		}
		this.sources = sources
		this.pages = pages
		this.loaded++
	}

	/** A collection's file, checked against the manifest, with its pictures' paths made into addresses. */
	async #fetch(c: Collection): Promise<MemoryRow[] | null> {
		const entry = this.manifest!.collections[c.key]
		const t0 = performance.now()
		try {
			const res = await fetch(`${DATA}/${entry.file}`)
			if (!res.ok) throw new Error(`${entry.file}: ${res.status}`)
			const bytes = await res.arrayBuffer()
			const rows = parseRows(entry.file, new TextDecoder().decode(bytes))
			const wrong = await fileProblems(c.key, entry, bytes, rows.length)
			if (wrong.length) this.problems = [...this.problems, ...wrong]
			resolvePictures(c, rows, DATA)
			this.timings.push({ key: c.key, fetched: t0, ready: performance.now(), rows: rows.length, bytes: bytes.byteLength })
			return rows
		} catch (e) {
			this.problems = [...this.problems, `Couldn’t load ${c.key}: ${(e as Error).message}`]
			return null
		}
	}

	#make(c: Collection, fields: Field[], rows: MemoryRow[]): BenchSource {
		const names = new Map<string, string>()
		for (const r of rows) names.set(r.id, String(r.values.name ?? r.id))
		this.names.set(c.kind, names)
		if (c.key === 'youtube') {
			for (const r of rows) {
				const yt = r.values.youtube
				const thumb = r.values.thumb
				const src = typeof thumb === 'string' ? thumb : (thumb as { src?: string } | null)?.src
				if (typeof yt === 'string' && src) this.thumbs.set(yt, src)
			}
		}
		return new BenchSource(c, fields, rows)
	}

	nameOf(id: string): string | null {
		return this.names.get(kindOf(id))?.get(rowOf(id)) ?? null
	}

	/**
	 * The page a row opens on: one in the section on screen that shows it (Seurat opens in Artists
	 * from an artwork), else any page that shows it, else its collection's first page.
	 */
	pageOf(id: string): Page | null {
		const c = byKind.get(kindOf(id))
		if (!c) return null
		const row = rowOf(id)
		const list = PAGES.filter((p) => p.collection === c.key)
		const has = (p: Page) => !p.only || !!this.pages[p.slug]?.rows.includes(row)
		return list.find((p) => p.section === this.section && has(p)) ?? list.find(has) ?? list[0] ?? null
	}

	/** Where a row is: its page's current view with the row open. */
	hrefOf(id: string): string | null {
		const p = this.pageOf(id)
		return p ? this.addresses[p.slug].hrefOf(this.views[p.slug].current, rowOf(id)) : null
	}
	open = (id: string) => {
		const href = this.hrefOf(id)
		if (href) location.hash = href
	}

	/** Every named row, for the command bar's search (join tables left out). */
	finds(): Item[] {
		void this.loaded
		const out: Item[] = []
		for (const c of COLLECTIONS) {
			if (c.join) continue
			const group = c.one.replace(/^an? /, '').replace(/^./, (x) => x.toUpperCase())
			for (const [row, label] of this.names.get(c.kind) ?? []) out.push({ id: `${c.kind}:${row}`, label, group, icon: c.icon, run: () => this.open(`${c.kind}:${row}`) })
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
				if (out.length >= 50) return out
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
		return c ? { label: c.one.replace(/^an? /, ''), icon: c.icon } : null
	},
	peek(id): RefPeek | null {
		const c = byKind.get(kindOf(id))
		const s = c && store.sources[c.key]
		if (!c || !s) return null
		const row = rowOf(id)
		const byId = new Map(s.fields.map((f) => [f.id, f]))
		const lines = c.peek.flatMap((fid) => {
			const f = byId.get(fid)
			if (!f) return []
			const text = formatValue(s.cell(row, fid).value, f, s.kinds)
			return text ? [{ name: f.name, value: text.length > 80 ? `${text.slice(0, 80)}…` : text }] : []
		})
		const about = c.about ? s.cell(row, c.about).value : null
		return { kind: c.one.replace(/^an? /, '').replace(/^./, (x) => x.toUpperCase()), lines, text: typeof about === 'string' ? (about.length > 240 ? `${about.slice(0, 240)}…` : about) : undefined }
	},
})

setMentionSource({
	search(query: string): MentionHit[] {
		const q = query.trim().toLowerCase()
		const out: MentionHit[] = []
		for (const c of COLLECTIONS) {
			if (c.join) continue
			for (const [row, name] of store.names.get(c.kind) ?? []) {
				if (q && !name.toLowerCase().includes(q)) continue
				out.push({ id: `${c.kind}:${row}`, label: name, group: c.one.replace(/^an? /, ''), icon: c.icon })
				if (out.length >= 30) return out
			}
		}
		return out
	},
	get(id) {
		const c = byKind.get(kindOf(id))
		const name = store.nameOf(id)
		return c && name != null ? { label: name, icon: c.icon, tip: c.one.replace(/^an? /, '') } : null
	},
	open: (id) => store.open(id),
})

/** YouTube's player loads only when a video is played: until then its card shows the thumbnail. */
const youtubeId = (href: string) => /(?:v=|youtu\.be\/|embed\/)([\w-]{11})/.exec(href)?.[1] ?? null
setEmbeds({
	player: (href) => knownEmbedUrl(href),
	card: (href) => {
		const id = youtubeId(href)
		return id ? { poster: store.thumbs.get(id) ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, provider: 'YouTube' } : null
	},
})
setPlayback({ pauseOffscreen: true, unloadEmbedsAfter: 60_000 })

;(globalThis as { __bench?: Store }).__bench = store
