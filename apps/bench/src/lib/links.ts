/**
 * The bench data's plain parts, kept apart from the store so tests run them on a fixture: reading
 * manifest.json and index.json, checking a file against the manifest, a file's rows (as rows or in
 * columns), paths made into addresses, and a playlist's picture.
 *
 * The data (PokéBench's format): manifest.json lists every file with its size and SHA-256;
 * index.json says each collection's kind, row count and files (one `path`, or `parts`). A file is
 * `{ rows: [{ id, values }] }`, or `{ offset, count, columns: { field: [...] } }` for a big one.
 * Links are `<kind>:<id>` and the data stores both sides.
 */
import type { MemoryRow } from '@parasolui/views'
import type { Collection } from './schema'

/** manifest.json: the dataset's version, and every file with its size and hash. */
export type Manifest = {
	version: string
	built?: string
	entries: { path: string; size: number; sha256?: string }[]
}

/** index.json: each collection's kind, row count and files. */
export type Index = {
	version?: string
	counts: Record<string, number>
	kinds?: Record<string, string>
	files: Record<string, { format: 'rows' | 'columns'; path?: string; parts?: string[] }>
}

/** What's wrong with manifest.json and index.json, or null when they can be read. */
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
	}
	return null
}

/** A collection's files, in order. */
export const filesOf = (i: Index, key: string): string[] => {
	const f = i.files[key]
	return f ? (f.parts ?? (f.path ? [f.path] : [])) : []
}

/** The SHA-256 of some bytes, as hex. */
export async function sha256(bytes: ArrayBuffer): Promise<string> {
	const hash = await crypto.subtle.digest('SHA-256', bytes)
	return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** How a file differs from what the manifest says (empty when it matches). */
export async function fileProblems(path: string, entry: Manifest['entries'][number] | undefined, bytes: ArrayBuffer): Promise<string[]> {
	if (!entry) return [`${path} isn’t in the manifest`]
	if (entry.size !== bytes.byteLength) return [`${path}: ${bytes.byteLength.toLocaleString()} bytes, the manifest says ${entry.size.toLocaleString()}`]
	if (entry.sha256 && (await sha256(bytes)) !== entry.sha256.toLowerCase()) return [`${path}: its SHA-256 isn’t the manifest’s`]
	return []
}

/** A file's rows: `{ rows }`, a bare array, `{ columns }` (the row id is `columns.id[i]`), or `.ndjson`. */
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

/** Whether a path is already an address (`https://…`, `/…`, `data:`). */
const absolute = (s: string) => /^([a-z][a-z0-9+.-]*:|\/)/i.test(s)

/**
 * A file value with its paths made into addresses under `base` (where the data is served): a path
 * string, or a Picture whose `src`, `thumb` and `poster` are paths. The data writes paths as
 * `./data/…`, for the data served at `/data`.
 */
export function under(base: string, value: unknown): unknown {
	const at = (s: string) => (absolute(s) ? s : `${base.replace(/\/$/, '')}/${s.replace(/^\.\/(data\/)?/, '')}`)
	if (typeof value === 'string') return value ? at(value) : value
	if (value && typeof value === 'object' && typeof (value as { src?: unknown }).src === 'string') {
		const p = { ...(value as Record<string, unknown>) }
		for (const k of ['src', 'thumb', 'poster']) if (typeof p[k] === 'string' && p[k]) p[k] = at(p[k] as string)
		return p
	}
	return value
}

/** Every image field's values (and `paths` field's) in these rows, made into addresses under `base`. Changes the rows. */
export function resolvePictures(c: Collection, rows: MemoryRow[], base: string) {
	const pics = [...c.fields.filter((f) => f.type === 'image').map((f) => f.id), ...(c.paths ?? [])]
	if (!pics.length) return
	for (const r of rows) for (const id of pics) if (r.values[id] != null) r.values[id] = under(base, r.values[id])
}

/** Gives each playlist without a picture its first video's thumbnail. Changes the rows. */
export function playlistCovers(playlists: MemoryRow[], videos: MemoryRow[]) {
	const thumbs = new Map(videos.map((v) => [`video:${v.id}`, v.values.thumbnail]))
	for (const p of playlists) {
		const first = (p.values.videos as string[] | undefined)?.[0]
		if (first && p.values.cover == null) p.values.cover = thumbs.get(first) ?? null
	}
}

/**
 * A Project Gutenberg text as paragraphs: the part between its START and END lines (all of it when
 * it has none), split at blank lines, each paragraph's hard-wrapped lines joined.
 */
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
