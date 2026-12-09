/**
 * The bench data's plain parts, kept apart from the store so tests run them on a fixture: what
 * manifest.json says, checking a collection's file against it, a file's paths made into addresses,
 * and links filled in both ways.
 */
import type { MemoryRow } from '@parasolui/views'
import type { Collection } from './schema'

/** manifest.json: the frozen dataset's version, and each collection's file with its size and hash. */
export type Manifest = {
	version: string
	built?: string
	collections: Record<string, { file: string; rows: number; bytes?: number; sha256?: string }>
	files?: { path: string; bytes: number; sha256?: string }[]
}

/** What's wrong with a manifest, or null when it can be read. */
export function manifestProblem(m: unknown): string | null {
	if (!m || typeof m !== 'object') return 'manifest.json isn’t an object'
	const o = m as Partial<Manifest>
	if (typeof o.version !== 'string') return 'manifest.json has no version'
	if (!o.collections || typeof o.collections !== 'object') return 'manifest.json lists no collections'
	for (const [key, c] of Object.entries(o.collections)) {
		if (!c || typeof c.file !== 'string' || typeof c.rows !== 'number') return `manifest.json: ${key} needs a file and a row count`
	}
	return null
}

/** The SHA-256 of some bytes, as hex. */
export async function sha256(bytes: ArrayBuffer): Promise<string> {
	const hash = await crypto.subtle.digest('SHA-256', bytes)
	return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** How a collection's file differs from what the manifest says (empty when it matches). */
export async function fileProblems(key: string, entry: Manifest['collections'][string], bytes: ArrayBuffer, rows: number): Promise<string[]> {
	const out: string[] = []
	if (entry.bytes != null && entry.bytes !== bytes.byteLength) out.push(`${key}: ${bytes.byteLength.toLocaleString()} bytes, the manifest says ${entry.bytes.toLocaleString()}`)
	if (entry.rows !== rows) out.push(`${key}: ${rows.toLocaleString()} rows, the manifest says ${entry.rows.toLocaleString()}`)
	if (entry.sha256 && (await sha256(bytes)) !== entry.sha256.toLowerCase()) out.push(`${key}: its SHA-256 isn’t the manifest’s`)
	return out
}

/** A collection file's rows: `{ rows: [...] }` JSON, or one row per line (`.ndjson`). */
export function parseRows(file: string, text: string): MemoryRow[] {
	if (file.endsWith('.ndjson')) {
		const out: MemoryRow[] = []
		for (const line of text.split('\n')) if (line.trim()) out.push(JSON.parse(line))
		return out
	}
	const data = JSON.parse(text) as { rows?: MemoryRow[] } | MemoryRow[]
	return Array.isArray(data) ? data : (data.rows ?? [])
}

/** Whether a path is already an address (`https://…`, `/…`, `data:`). */
const absolute = (s: string) => /^([a-z][a-z0-9+.-]*:|\/)/i.test(s)

/**
 * A picture value with its paths made into addresses under `base` (the data's folder): a path
 * string, or a Picture whose `src`, `thumb` and `poster` are paths.
 */
export function under(base: string, value: unknown): unknown {
	const at = (s: string) => (absolute(s) ? s : `${base.replace(/\/$/, '')}/${s.replace(/^\.\//, '')}`)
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

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : typeof v === 'string' && v ? [v] : [])

/**
 * Fills in each link's other side: for every ref field with `back`, each row it points at gets this
 * row in its `back` field (added to what the data already has there, no repeats). `rows` holds the
 * collections loaded so far, by key; a link to one that isn't there is left alone. Changes the rows.
 */
export function linkBothWays(collections: Collection[], rows: Map<string, MemoryRow[]>) {
	const byKind = new Map(collections.map((c) => [c.kind, c]))
	for (const c of collections) {
		const from = rows.get(c.key)
		if (!from) continue
		for (const f of c.fields) {
			if (f.type !== 'ref' || !f.back) continue
			const target = byKind.get(f.refKinds?.[0] ?? '')
			const to = target && rows.get(target.key)
			if (!target || !to) continue
			const many = target.fields.find((x) => x.id === f.back)?.many !== false
			const index = new Map(to.map((r) => [r.id, r]))
			// What the target rows hold already, so a link the data has both ways isn't added twice.
			const have = new Map<string, Set<string>>()
			for (const r of from) {
				for (const id of ids(r.values[f.id])) {
					const t = index.get(id.slice(id.indexOf(':') + 1))
					if (!t) continue
					let set = have.get(t.id)
					if (!set) have.set(t.id, (set = new Set(ids(t.values[f.back]))))
					set.add(`${c.kind}:${r.id}`)
				}
			}
			for (const [id, set] of have) {
				const list = [...set]
				index.get(id)!.values[f.back] = many ? list : (list[0] ?? null)
			}
		}
	}
}
