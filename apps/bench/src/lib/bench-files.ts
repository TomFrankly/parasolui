import type { MemoryRow } from '@parasolui/views'
import type { Collection } from './schema'
import type { Relation } from './relations'
import { planVisits } from './visits'

export type Manifest = {
	version: string
	built?: string
	entries: { path: string; size: number; sha256?: string }[]
	/** bench v2: the media files are listed in a file of their own, which a first view doesn't need. */
	media?: { path: string; files: number; bytes: number }
}

/** Long text a row's page shows, in files of `rows` rows each, in the collection's order. */
export type PageText = { fields: string[]; rows: number; parts: string[] }

export type Index = {
	version?: string
	counts: Record<string, number>
	kinds?: Record<string, string>
	/** A collection is one file (`path`) or parts of `partRows` rows each (`parts`). */
	files: Record<string, { format: 'rows' | 'columns'; path?: string; parts?: string[]; partRows?: number; pageText?: PageText }>
	/** bench v2 stores each relation on its `a` side; the app works out the `b` side (relations.ts). */
	relations?: Relation[]
}

export function dataProblem(m: unknown, i: unknown): string | null {
	const mo = m as Partial<Manifest> | null
	if (!mo || typeof mo !== 'object') return 'manifest.json isn’t an object'
	if (typeof mo.version !== 'string') return 'manifest.json has no version'
	if (!Array.isArray(mo.entries)) return 'manifest.json lists no files'
	const io = i as Partial<Index> | null
	if (!io || typeof io !== 'object' || !io.files || typeof io.files !== 'object') return 'index.json lists no collections'
	for (const [key, f] of Object.entries(io.files)) {
		if (!f || (!f.path && !f.parts?.length)) return `index.json: ${key} has no files`
		if (typeof io.counts?.[key] !== 'number') return `index.json: ${key} has no row count`
		if (f.pageText && (!f.pageText.parts?.length || !(f.pageText.rows > 0))) return `index.json: ${key}’s page text has no files`
	}
	return null
}

export const filesOf = (i: Index, key: string): string[] => {
	const f = i.files[key]
	return f ? (f.parts ?? (f.path ? [f.path] : [])) : []
}

/** The file holding a row's page text, from the row's place in its collection. */
export const pageTextFile = (t: PageText, at: number): string | undefined => t.parts[Math.floor(at / t.rows)]

export async function sha256(bytes: ArrayBuffer): Promise<string> {
	const hash = await crypto.subtle.digest('SHA-256', bytes)
	return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function fileProblems(path: string, entry: Manifest['entries'][number] | undefined, bytes: ArrayBuffer): Promise<string[]> {
	if (!entry) return [`${path} isn’t in the manifest`]
	if (entry.size !== bytes.byteLength) return [`${path}: ${bytes.byteLength.toLocaleString()} bytes, the manifest says ${entry.size.toLocaleString()}`]
	if (entry.sha256 && (await sha256(bytes)) !== entry.sha256.toLowerCase()) return [`${path}: its SHA-256 isn’t the manifest’s`]
	return []
}

/** A big collection is stored by column, which is smaller and faster to parse than rows. */
export function parseRows(file: string, text: string): MemoryRow[] {
	if (file.endsWith('.ndjson')) {
		const out: MemoryRow[] = []
		for (const line of text.split('\n')) if (line.trim()) out.push(JSON.parse(line))
		return out
	}
	const data = JSON.parse(text) as { rows?: MemoryRow[]; count?: number; columns?: Record<string, unknown[]> } | MemoryRow[]
	if (Array.isArray(data)) return data
	if (data.columns) {
		const cols = Object.entries(data.columns).filter(([f]) => f !== 'id')
		const ids = data.columns.id ?? []
		const n = data.count ?? ids.length
		const out: MemoryRow[] = new Array(n)
		for (let i = 0; i < n; i++) {
			const values: Record<string, unknown> = {}
			for (const [f, col] of cols) values[f] = col[i]
			out[i] = { id: String(ids[i] ?? i), values }
		}
		return out
	}
	return data.rows ?? []
}

export type Loaded = { rows: MemoryRow[]; bytes: number }

/**
 * Fetches a collection's rows from the data at `base`, ready to show: each file parsed, `prepare` run
 * and its pictures' addresses made (`resolvePictures`). `parts` fetches only its first parts (a
 * collection in one file is always whole). With `entries` (manifest.json's), each file is checked
 * against them, and a whole collection against index.json's count; `problem` hears what doesn't
 * match. `progress` hears the rows in so far after each file. Throws on a file that can't be fetched.
 * The bench's Store and the landing page's Data views section both load through this.
 */
export async function loadRows(
	base: string,
	index: Index,
	c: Collection,
	o: { parts?: number; media?: string; entries?: ReadonlyMap<string, Manifest['entries'][number]>; problem?: (text: string) => void; progress?: (rows: number) => void; signal?: AbortSignal } = {},
): Promise<Loaded> {
	const all = filesOf(index, c.key)
	const files = o.parts == null ? all : all.slice(0, Math.max(1, o.parts))
	let bytes = 0
	let rowsIn = 0
	const parts = await Promise.all(
		files.map(async (file) => {
			const res = await fetch(`${base}/${file}`, { signal: o.signal })
			if (!res.ok) throw new Error(`${file}: ${res.status}`)
			const raw = await res.arrayBuffer()
			bytes += raw.byteLength
			if (o.entries) for (const p of await fileProblems(file, o.entries.get(file), raw)) o.problem?.(p)
			const rows = parseRows(file, new TextDecoder().decode(raw))
			rowsIn += rows.length
			o.progress?.(rowsIn)
			return rows
		}),
	)
	const rows = parts.length === 1 ? parts[0] : parts.flat()
	const want = index.counts[c.key]
	if (o.entries && files.length === all.length && want !== rows.length) o.problem?.(`${c.key}: ${rows.length.toLocaleString()} rows, index.json says ${want.toLocaleString()}`)
	if (c.prepare) for (const r of rows) c.prepare(r.values)
	if (c.visits) planVisits(rows)
	resolvePictures(c, rows, base, o.media)
	return { rows, bytes }
}

const absolute = (s: string) => /^([a-z][a-z0-9+.-]*:|\/)/i.test(s)

/** How wide the data's own thumbnails are (its build makes them), and so what a remote picture's thumbnail is asked for at. */
export const THUMB_WIDTH = 400
const WIKIMEDIA_FILE = /^https?:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//i
const GOOGLE_SIZED = /^(https:\/\/yt3\.(?:ggpht|googleusercontent)\.com\/.*=s)(\d+)/i

/**
 * A remote picture's thumbnail, made by its own server on request: Wikimedia Commons sends the file
 * at a width (rounded up to one of its standard sizes), YouTube an avatar at a size
 * (never larger than it already is). Null for others.
 */
export function remoteThumb(src: string): string | null {
	const [url, fragment] = src.split(/(?=#)/)
	if (WIKIMEDIA_FILE.test(url)) return `${url.replace(/^http:/i, 'https:')}${url.includes('?') ? '&' : '?'}width=${THUMB_WIDTH}${fragment ?? ''}`
	const sized = GOOGLE_SIZED.exec(src)
	return sized && Number(sized[2]) > THUMB_WIDTH ? src.replace(GOOGLE_SIZED, `$1${THUMB_WIDTH}`) : null
}

/**
 * The data writes paths as `./data/…`; `base` is where it is actually served, and `media` where its
 * `media/…` files are (a version can reuse an earlier one's); a picture's srcset too. A remote picture gets its `remoteThumb`.
 */
export function dataUrl(base: string, value: unknown, media = base): unknown {
	const at = (s: string) => {
		if (absolute(s)) return s
		const path = s.replace(/^\.\/(data\/)?/, '')
		return `${(path.startsWith('media/') ? media : base).replace(/\/$/, '')}/${path}`
	}
	if (typeof value === 'string') {
		const thumb = value && remoteThumb(value)
		return thumb ? { src: value, thumb } : value ? at(value) : value
	}
	if (value && typeof value === 'object' && typeof (value as { src?: unknown }).src === 'string') {
		const p = { ...(value as Record<string, unknown>) }
		for (const k of ['src', 'thumb', 'poster']) if (typeof p[k] === 'string' && p[k]) p[k] = at(p[k] as string)
		if (Array.isArray(p.srcset)) p.srcset = (p.srcset as { src: string; width: number }[]).map((c) => ({ ...c, src: at(c.src) }))
		if (!p.thumb) {
			const thumb = remoteThumb(p.src as string)
			if (thumb) p.thumb = thumb
		}
		return p
	}
	return value
}

export function resolvePictures(c: Collection, rows: MemoryRow[], base: string, media = base) {
	const pics = [...c.fields.filter((f) => f.type === 'image').map((f) => f.id), ...(c.paths ?? [])]
	if (!pics.length) return
	for (const r of rows) for (const id of pics) if (r.values[id] != null) r.values[id] = dataUrl(base, r.values[id], media)
}

/** Most playlists have no picture in the data; their first video's thumbnail stands in. */
export function playlistCovers(playlists: MemoryRow[], videos: MemoryRow[]) {
	const thumbs = new Map(videos.map((v) => [`video:${v.id}`, v.values.thumbnail]))
	for (const p of playlists) {
		const first = (p.values.videos as string[] | undefined)?.[0]
		if (first && p.values.cover == null) p.values.cover = thumbs.get(first) ?? null
	}
}

/** Gutenberg wraps each book in a license header and footer, and hard-wraps its lines. */
export function bookParagraphs(text: string): string[] {
	const lines = text.replace(/\r\n?/g, '\n').split('\n')
	const start = lines.findIndex((l) => /^\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG/i.test(l))
	const end = lines.findIndex((l) => /^\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i.test(l))
	const body = lines.slice(start + 1, end > start ? end : lines.length).join('\n')
	return body
		.split(/\n[ \t]*\n+/)
		.map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
		.filter(Boolean)
}
