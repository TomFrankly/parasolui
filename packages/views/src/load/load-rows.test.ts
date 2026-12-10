// loadRows reads files of rows (newline-delimited JSON, an array, { rows } or { columns }), checks
// each against its SHA-256 when given one, and puts the rows into a source in parts, the source
// `loading` until the last is in.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MemoryRow } from '../sources/memory.svelte'
import { loadRows, parseJsonRows, parseNdjsonLines, sha256Hex, type RowSink } from './load-rows'

const rows = (n: number, from = 0): MemoryRow[] => Array.from({ length: n }, (_, i) => ({ id: `r${from + i + 1}`, values: { name: `Row ${from + i + 1}` } }))
const ndjson = (list: MemoryRow[]) => list.map((r) => JSON.stringify(r)).join('\n')

/** A source that notes what it's told: each part, and whether it was loading as each came. */
function sink() {
	const parts: MemoryRow[][] = []
	const s: RowSink & { parts: MemoryRow[][]; seen: { loading: boolean; total: number | null | undefined }[] } = {
		loading: false,
		total: null,
		parts,
		seen: [],
		put(r) {
			parts.push(r)
			this.seen.push({ loading: this.loading, total: this.total })
		},
	}
	return s
}

function serve(files: Record<string, string>) {
	vi.stubGlobal('fetch', async (url: string) => {
		const path = new URL(url).pathname
		return path in files ? new Response(files[path]) : new Response('', { status: 404 })
	})
}

afterEach(() => vi.unstubAllGlobals())

describe('parsing rows', () => {
	it('reads every way a file of rows is written', () => {
		const want = rows(3)
		expect(parseNdjsonLines(ndjson(want).split('\n').concat(''))).toEqual(want)
		expect(parseJsonRows(JSON.stringify(want))).toEqual(want)
		expect(parseJsonRows(JSON.stringify({ rows: want }))).toEqual(want)
		expect(parseJsonRows(JSON.stringify({ columns: { id: ['r1', 'r2', 'r3'], name: ['Row 1', 'Row 2', 'Row 3'] }, count: 3 }))).toEqual(want)
		// A flat row: its id, and every other key a value.
		expect(parseJsonRows('[{"id":"r1","name":"Row 1"}]')).toEqual([want[0]])
	})
})

describe('loadRows', () => {
	it('puts every row in, file by file, loading until the last part', async () => {
		serve({ '/a.ndjson': ndjson(rows(1200)), '/b.json': JSON.stringify(rows(800, 1200)) })
		const s = sink()
		const n = await loadRows(s, [{ url: '/a.ndjson', rows: 1200 }, { url: '/b.json', rows: 800 }], { worker: false })
		expect(n).toBe(2000)
		expect(s.parts.flat().map((r) => r.id)).toEqual(rows(2000).map((r) => r.id))
		expect(s.parts.length).toBeGreaterThan(1)
		expect(s.seen.every((x) => x.loading && x.total === 2000)).toBe(true)
		expect(s.loading).toBe(false)
		expect(s.total).toBeNull()
	})

	it('hands on no row from a file whose SHA-256 is not the one given', async () => {
		const text = ndjson(rows(10))
		serve({ '/a.ndjson': text })
		const right = await sha256Hex(new TextEncoder().encode(text))
		const ok = sink()
		expect(await loadRows(ok, { url: '/a.ndjson', sha256: right }, { worker: false })).toBe(10)
		const bad = sink()
		await expect(loadRows(bad, { url: '/a.ndjson', sha256: '0'.repeat(64) }, { worker: false })).rejects.toThrow("doesn't match its SHA-256")
		expect(bad.parts).toEqual([])
		expect(bad.loading).toBe(false)
	})

	it('stops when asked, the rows in so far kept', async () => {
		serve({ '/a.ndjson': ndjson(rows(5000)) })
		const s = sink()
		const stop = new AbortController()
		const load = loadRows(s, '/a.ndjson', { worker: false, signal: stop.signal, prepare: (r) => (stop.abort(), r) })
		await expect(load).rejects.toThrow()
		expect(s.parts.flat().length).toBeLessThan(5000)
		expect(s.loading).toBe(false)
	})

	it('says when a file is missing', async () => {
		serve({})
		await expect(loadRows(sink(), '/gone.ndjson', { worker: false })).rejects.toThrow("Couldn't load")
	})
})
