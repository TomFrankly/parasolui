/**
 * The Data views section's data: one of Parasol Bench's collections, picked in the toolbar's Dataset
 * menu, read with the bench's own schema and loader (apps/bench/src/lib/schema.ts and
 * bench-files.ts). Nothing is fetched until the section mounts (it mounts as it nears the window),
 * and it starts on the bench's artworks.
 *
 * A dataset shows its first FIRST_ROWS rows; Load all rows shows every row, fetching the rest of a
 * collection kept in parts (artworks, books, earthquakes) then. The views are the bench's own for
 * that collection where it has one of a layout (its section's starters), plain ones made from its
 * properties where it doesn't. Links to other collections (an artwork's artists) are left out:
 * they'd need those collections too. The few in NAMED are shown by name instead, as tags: the linked
 * collection is fetched with the dataset, once.
 *
 * A row's page is the bench's (page-source.ts): its text (an artwork's description, a book's
 * summary) is fetched as the page opens, a book's full text after it, and a video's page shows its
 * still with a play button, loading YouTube's player (youtube-nocookie.com) only when it's clicked.
 *
 * Without the bench's data (a build with no data address, or a data host that can't be reached),
 * the section shows the Database demo's 95 artworks instead (artworks.ts, loaded only then).
 */
import { MemorySource, type MemoryRow } from '@parasolui/views'
import { canWrap, groupBy, makeView, setWrap, type Field, type ViewConfig, type ViewKind } from '@parasolui/views/core'
import type { IconName } from '@parasolui/ui/icon'
import { PAGES, byKey, choicesOf, type Collection } from '../../../../bench/src/lib/schema'
import { filesOf, loadRows, type Index, type Manifest } from '../../../../bench/src/lib/bench-files'
import { PageSource } from '../../../../bench/src/lib/page-source'
import { PageTexts } from '../../../../bench/src/lib/page-text.svelte'
import { PLAYBACK, videoCard, videoStills, youtubePlayer } from '../../../../bench/src/lib/page'
import { VISIT, withVisits } from './visits'

/** Where the bench's data is (vite.config.ts): null on a build without it. */
export const DATA: string | null = typeof __SITE_DATA__ === 'string' ? __SITE_DATA__ : null
const MEDIA: string | undefined = typeof __SITE_MEDIA__ === 'string' ? __SITE_MEDIA__ : undefined

/** The rows a dataset shows until Load all rows is on. */
export const FIRST_ROWS = 100
export const FIRST = 'artworks'
const ORDER: ViewKind[] = ['table', 'board', 'gallery', 'list', 'calendar']

/** The collections a visitor can pick, the biggest first, named as the bench names one of their rows; join tables aren't among them. */
const KEYS = ['artworks', 'books', 'earthquakes', 'people', 'places', 'videos', 'subjects', 'terms', 'styles', 'playlists', 'centuries', 'roles', 'channels']

export type DatasetOption = { value: string; label: string; icon: IconName }
export const OPTIONS: DatasetOption[] = KEYS.map((key) => {
	const c = byKey.get(key)!
	return { value: key, label: c.label, icon: c.icon }
})

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/**
 * Links shown by the linked rows' names (a multi-select of names), so they show in the views and a
 * search finds them: a collection's link property, and the collection it links to.
 */
const NAMED: Record<string, { field: string; to: string }[]> = {
	books: [{ field: 'authors', to: 'people' }],
}

/** Collections with no day of their own, given a Visit date (visits.ts) so the calendar shows them, colored by this property. */
const VISITED: Record<string, string> = { artworks: 'departmentTitle' }

/** The rows with each NAMED link's ids (`person:Q5682`) turned into the linked rows' names. */
function named(key: string, rows: MemoryRow[], names: Map<string, Map<string, string>>): MemoryRow[] {
	const links = NAMED[key]
	if (!links) return rows
	return rows.map((r) => {
		const values = { ...r.values }
		for (const { field, to } of links) {
			const v = values[field]
			const byId = names.get(to)
			values[field] = (Array.isArray(v) ? v : v == null ? [] : [v]).map((x) => {
				const id = String(x)
				return byId?.get(id.slice(id.indexOf(':') + 1)) ?? id
			})
		}
		return { ...r, values }
	})
}

/** The properties the section shows: the collection's own, without its links to other collections (but NAMED's, as names). */
function fieldsOf(c: Collection, rows: MemoryRow[]): Field[] {
	const links = new Set((NAMED[c.key] ?? []).map((l) => l.field))
	return c.fields
		.filter((f) => f.type !== 'ref' || links.has(f.id))
		.map((f) => (f.type === 'ref' ? ({ id: f.id, name: f.name, type: 'multi' } as Field) : f))
		.map((f) => (f.type === 'choice' || f.type === 'multi' ? { ...f, options: choicesOf(rows, f) } : f))
		.concat(c.key in VISITED ? [VISIT] : [])
}

/** Properties with short values, for a card, a list row or a table with few of its own. */
const SHORT = new Set(['text', 'number', 'date', 'choice', 'checkbox'])
/** A table shows at least this many properties. */
const TABLE_MIN = 5

/**
 * One view per layout, in the switcher's order, each with its layout as its id: the bench's own
 * view of that layout for the collection (its starters) where there is one, a plain one where not.
 * A table shows what the bench's does, topped up with short properties when its links left it few.
 */
function viewsOf(c: Collection, fields: Field[]): ViewConfig[] {
	const page = PAGES.find((p) => p.collection === c.key && !p.only) ?? PAGES.find((p) => p.collection === c.key)
	const starters = page?.starters(fields) ?? []
	const choice = fields.find((f) => f.type === 'choice')
	const image = fields.find((f) => f.type === 'image')
	const short = fields.filter((f) => !f.primary && SHORT.has(f.type))
	const few = new Set([...fields.filter((f) => f.primary), ...short.slice(0, 3)].map((f) => f.id))
	return ORDER.map((kind) => {
		const own = starters.find((v) => v.kind === kind)
		const v = own ? structuredClone(own) : makeView(fields, { kind })
		v.id = kind
		v.name = cap(kind)
		v.sidePeek = { ...v.sidePeek, show: 'table' }
		if (kind === 'table') {
			const shown = new Set(own ? v.fields.filter((x) => !x.hidden).map((x) => x.id) : fields.map((f) => f.id))
			for (const f of short) if (shown.size < TABLE_MIN) shown.add(f.id)
			v.fields = [...shown].map((id) => ({ id, hidden: false })).concat(fields.filter((f) => !shown.has(f.id)).map((f) => ({ id: f.id, hidden: true })))
			for (const f of fields) if (canWrap(f)) setWrap(v, f.id, false)
			return v
		}
		if (kind === 'calendar' && c.key in VISITED) {
			v.calendar = { ...v.calendar, field: VISIT.id, color: VISITED[c.key] }
			v.fields = fields.map((f) => ({ id: f.id, hidden: !f.primary }))
			return v
		}
		if (own) return v
		v.fields = fields.map((f) => ({ id: f.id, hidden: !few.has(f.id) && f.id !== image?.id }))
		if (kind === 'board' && choice) {
			groupBy(v, choice)
			if (v.group) v.group.hideEmpty = true
		}
		if (image) v.gallery = { ...v.gallery, cover: image.id, fit: 'cover', size: kind === 'board' ? 's' : 'm' }
		return v
	})
}

/** Video pages' players: a card with the video's still until it's played (the bench's own). */
const VIDEO_PAGES = (rows: MemoryRow[]) => ({ embeds: { player: youtubePlayer, card: videoCard(videoStills(rows)) }, playback: PLAYBACK })

export class Datasets {
	/** The dataset on show (or on its way); null for the built-in artworks. */
	id = $state<string | null>(DATA ? FIRST : null)
	/** Load all rows. */
	all = $state(false)
	/** Rows' page text (an artwork's description), fetched as a row's page opens. */
	#texts = new PageTexts(DATA ?? '', () => this.index)
	/** Until the first dataset is in: the artworks' properties and views, with no rows (ViewHost's `loading`). */
	source = $state.raw<MemorySource>(new PageSource(this.#texts, byKey.get(FIRST)!, fieldsOf(byKey.get(FIRST)!, []), []))
	views = $state<ViewConfig[]>(viewsOf(byKey.get(FIRST)!, fieldsOf(byKey.get(FIRST)!, [])))
	/** Rows on show, and how many the dataset has. */
	rows = $state(0)
	total = $state(0)
	/** Rows in so far while a dataset loads; null when nothing is loading. */
	loading = $state<number | null>(DATA ? 0 : null)
	/** Rows the loading dataset is fetching. */
	want = $state(0)
	failed = $state<string | null>(null)
	/** Whether a dataset has come in yet (until then the view shows its skeleton). */
	ready = $state(false)
	index = $state.raw<Index | null>(null)
	#manifest: Manifest | null = null
	#meta: Promise<void> | null = null
	#abort: AbortController | null = null
	/** Linked collections' names by row id (NAMED), fetched once each. */
	#names = new Map<string, Map<string, string>>()
	/** The dataset's rows fetched so far, and whether they're all of it. */
	#fetched: { key: string; rows: MemoryRow[]; whole: boolean } | null = null

	constructor() {
		if (DATA) void this.#show(FIRST, false).then((ok) => {
			if (!ok) return this.#builtIn()
		})
		else void this.#builtIn()
	}

	/** Whether Load all rows would show more. */
	get more(): boolean {
		return !!this.id && this.total > FIRST_ROWS
	}

	/** How many bytes all of a collection's files hold, uncompressed (manifest.json's sizes). */
	bytesOf(key: string): number {
		if (!this.index || !this.#manifest) return 0
		const files = new Set(filesOf(this.index, key))
		return this.#manifest.entries.reduce((n, e) => n + (files.has(e.path) ? e.size : 0), 0)
	}

	/** The Database demo's artworks: the section without the bench's data. */
	async #builtIn() {
		const { artworkSource, artworkViews } = await import('./artworks')
		this.source = artworkSource()
		this.views = artworkViews()
		this.id = null
		this.rows = this.total = this.source.rows.length
		this.loading = null
		this.ready = true
	}

	#readMeta(): Promise<void> {
		this.#meta ??= (async () => {
			const json = async (file: string) => {
				const res = await fetch(`${DATA}/${file}`)
				if (!res.ok) throw new Error(`${file}: ${res.status}`)
				return res.json()
			}
			const [i, m] = await Promise.all([json('index.json'), json('manifest.json')])
			this.index = i as Index
			this.#manifest = m as Manifest
		})().catch((e) => {
			this.#meta = null
			throw e
		})
		return this.#meta
	}

	/** Fetches the names NAMED needs for a collection, unless they're in. */
	async #readNames(key: string, signal: AbortSignal) {
		for (const { to } of NAMED[key] ?? []) {
			const c = byKey.get(to)
			if (!c || this.#names.has(to)) continue
			const { rows } = await loadRows(DATA!, this.index!, c, { media: MEDIA, signal })
			this.#names.set(to, new Map(rows.map((r) => [String(r.id), String(r.values.name ?? r.id)])))
		}
	}

	async pick(id: string) {
		if (id === this.id && this.loading == null) return
		const was = this.id
		const all = this.all
		this.id = id
		this.failed = null
		// Another dataset starts with its first rows: Load all rows is asked for each one.
		this.all = false
		if (!(await this.#show(id, false))) {
			this.id = was
			this.all = all
		}
	}

	/** Load all rows turned on or off: the dataset on show again, whole or its first rows. */
	async setAll(on: boolean) {
		this.all = on
		if (!this.id || !this.more) return
		if (!(await this.#show(this.id, true))) this.all = !on
	}

	/**
	 * Shows a collection: its first rows, or all of them with Load all rows, fetching only what isn't
	 * in yet (a collection in one file is whole once fetched). `keep` keeps the views on show (the
	 * same dataset, more or fewer rows). False if it couldn't be fetched.
	 */
	async #show(key: string, keep: boolean): Promise<boolean> {
		const c = byKey.get(key)
		if (!c || !DATA) return false
		this.#abort?.abort()
		const abort = new AbortController()
		this.#abort = abort
		try {
			let got = this.#fetched?.key === key ? this.#fetched : null
			if (!got || (this.all && !got.whole)) {
				this.loading = 0
				await this.#readMeta()
				if (abort.signal.aborted) return true
				const index = this.index!
				if (!(key in index.files)) throw new Error(`the data has no ${c.label.toLowerCase()} collection`)
				const parts = filesOf(index, key).length
				const whole = this.all || parts === 1
				this.total = index.counts[key]
				// Counted while every row is on its way; a first part (one file) just says it's loading.
				this.want = whole && parts > 1 ? this.total : 0
				const [{ rows }] = await Promise.all([
					loadRows(DATA, index, c, { media: MEDIA, parts: whole ? undefined : 1, signal: abort.signal, progress: (n) => !abort.signal.aborted && (this.loading = n) }),
					this.#readNames(key, abort.signal),
				])
				if (abort.signal.aborted) return true
				got = this.#fetched = { key, rows: key in VISITED ? withVisits(named(key, rows, this.#names)) : named(key, rows, this.#names), whole }
				this.#texts.place(c, rows)
			}
			this.total = this.index!.counts[key]
			// Load all rows turned off: only the first part is kept, so the rest's memory goes back.
			const first = this.index!.files[key]?.partRows
			if (!this.all && got.whole && first && filesOf(this.index!, key).length > 1) got = this.#fetched = { key, rows: got.rows.slice(0, first), whole: false }
			const rows = this.all ? got.rows : got.rows.slice(0, FIRST_ROWS)
			const fields = fieldsOf(c, rows)
			const views = keep ? this.views : viewsOf(c, fields)
			const source = new PageSource(this.#texts, c, fields, rows)
			if (key === 'videos') source.editorServices = VIDEO_PAGES(rows)
			this.source = source
			this.views = views
			this.rows = rows.length
			this.loading = null
			this.ready = true
			return true
		} catch (e) {
			if (abort.signal.aborted) return true
			this.loading = null
			this.failed = `Couldn’t load ${c.label.toLowerCase()} data: ${(e as Error).message}`
			return false
		} finally {
			if (this.#abort === abort) this.#abort = null
		}
	}
}
