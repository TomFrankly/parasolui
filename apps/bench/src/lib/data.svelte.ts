import { MemorySource, persistedViews, ViewAddress, type MemoryRow, type PersistedViews } from '@parasolui/views'
import { formatValue, setRefResolver, type Field, type RefPeek } from '@parasolui/views/core'
import { knownEmbedUrl, setEmbeds, setMentionSource, setPlayback, type MentionHit } from '@parasolui/editor'
import type { Item } from '@parasolui/ui/actions'
import { choicesOf, COLLECTIONS, PAGES, byKey, byKind, type Collection, type Page, type Section } from './schema'
import { bookParagraphs, dataProblem, fileProblems, filesOf, parseRows, playlistCovers, resolvePictures, type Index, type Manifest } from './bench-files'

export const DATA: string = typeof __BENCH_DATA__ === 'string' ? __BENCH_DATA__ : './data'

type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string }
const para = (text: unknown): Node[] => (typeof text === 'string' && text.trim() ? [{ type: 'paragraph', content: [{ type: 'text', text }] }] : [])

/** The most rows a link search and an @-mention search list. */
const LINK_RESULTS = 50
const MENTION_RESULTS = 30
/** A hover card's line and its text, cut to these lengths. */
const PEEK_LINE = 80
const PEEK_TEXT = 240

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text)

const LOADING_TEXT = 'Loading the full text…'

export function bodyOf(c: Collection, v: (field: string) => unknown): Node | null {
	const blocks: Node[] = []
	const name = String(v('name') ?? '')
	if (c.key === 'videos') {
		const yt = v('youtubeId')
		const file = v('video') as { src?: string; poster?: string } | null
		if (typeof yt === 'string' && yt) blocks.push({ type: 'embed', attrs: { href: `https://www.youtube.com/watch?v=${yt}`, title: name } })
		else if (file?.src) blocks.push({ type: 'video', attrs: { src: file.src, poster: file.poster ?? null, title: name } })
	}
	if (c.about) blocks.push(...para(v(c.about)))
	if (c.key === 'books' && (v('text') as { src?: string } | null)?.src) blocks.push(...para(LOADING_TEXT))
	return blocks.length ? { type: 'doc', content: [...blocks, { type: 'paragraph' }] } : null
}

export class BenchSource extends MemorySource {
	readonly collection: Collection
	constructor(c: Collection, fields: Field[], rows: MemoryRow[]) {
		super(fields, rows)
		this.collection = c
		this.can = { edit: false, moveRows: false, editFields: false, undo: false, addRow: false }
		this.removeRows = undefined as never
	}
	#byId: Map<string, MemoryRow> | null = null
	#texts = new Set<string>()
	override body(row: string) {
		const own = super.body(row)
		if (own) return own
		// The row's data, not its cells: a film's `video` isn't a field it shows.
		this.#byId ??= new Map(this.data.map((r) => [r.id, r]))
		const values = this.#byId.get(row)?.values ?? {}
		const doc = bodyOf(this.collection, (f) => values[f])
		const text = (values.text as { src?: string } | null)?.src
		if (doc && text && this.collection.key === 'books') void this.#loadText(row, text, doc)
		return doc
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
			rest = [{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Full text' }] }, ...paras.flatMap(para)]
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

class Store {
	manifest = $state.raw<Manifest | null>(null)
	index = $state.raw<Index | null>(null)
	sources = $state.raw<Record<string, BenchSource>>({})
	pages = $state.raw<Record<string, BenchSource>>({})
	loaded = $state(0)
	failed = $state<string | null>(null)
	problems = $state<string[]>([])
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
		const [videos, playlists] = [all.get('videos'), all.get('playlists')]
		if (videos && playlists) playlistCovers(playlists, videos)
		this.#add([...all].map(([key, rows]) => [byKey.get(key)!, rows]))
		this.ready = true
	}

	need(p: Page): Promise<void> {
		const c = byKey.get(p.collection)
		if (!c?.big || !this.index || !(c.key in this.index.files)) return Promise.resolve()
		let wait = this.#loading.get(c.key)
		if (!wait) {
			wait = this.#fetch(c).then((rows) => {
				if (rows) this.#add([[c, rows]])
			})
			this.#loading.set(c.key, wait)
		}
		return wait
	}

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
			this.timings.push({ key: c.key, fetched: t0, ready: performance.now(), rows: rows.length, bytes: size })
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
		if (c.key === 'videos') {
			for (const r of rows) {
				const yt = r.values.youtubeId
				const pic = r.values.thumbnail as { src?: string; thumb?: string } | null
				const src = pic?.src
				if (typeof yt === 'string' && src) this.thumbs.set(yt, src)
			}
		}
		return new BenchSource(c, fields, rows)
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
			return text ? [{ name: f.name, value: clip(text, PEEK_LINE) }] : []
		})
		const about = c.about ? s.cell(row, c.about).value : null
		return { kind: c.label, lines, text: typeof about === 'string' ? clip(about, PEEK_TEXT) : undefined }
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

