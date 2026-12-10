/**
 * Fills a source with the rows in one or more files, in parts, without holding up the page: the
 * files are fetched, checked and parsed in a worker, and their rows go into the source a part at a
 * time, each part sized to take a few milliseconds, so the view draws the first rows at once and
 * stays smooth to scroll, sort and type in while the rest come.
 *
 *   const source = new MemorySource(fields)
 *   await loadRows(source, [{ url: '/data/works.ndjson', sha256: '…', rows: 100_000 }])
 *
 * The source is any with `put` and the loading state (DataSource `loading`, `total`): MemorySource
 * is one. While the rows come the source says it's `loading`, and `total` is the rows to expect
 * when the files say (`rows`) or `total` is given; the views draw stand-ins for those not in yet.
 *
 * How to choose between holding every row, filling in parts and paging: see the package's README.
 */
import type { MemoryRow } from '../sources/memory.svelte'
import { readRows, type RowFile } from './read-rows'
import type { FromWorker, ToWorker } from './read-rows.worker'

export type { RowFile } from './read-rows'
export { readRows, parseJsonRows, parseNdjsonLines, sha256Hex } from './read-rows'

/** A source rows go into in parts: MemorySource, or any with `put` and the loading state. */
export interface RowSink {
	/** Rows are still on their way (DataSource `loading`). */
	loading: boolean
	/** How many rows there will be, when known (DataSource `total`). */
	total?: number | null
	/** Adds rows after those in. */
	put(rows: MemoryRow[]): unknown
}

export interface LoadRowsOptions {
	/** How many rows to expect in all; by default the files' `rows` added up, when every file says. */
	total?: number
	/** Turns each row as read into the row the source holds (on the page, as its part goes in). */
	prepare?: (row: MemoryRow) => MemoryRow
	/** Stops the load: the rows in so far stay, and the promise rejects with the signal's reason. */
	signal?: AbortSignal
	/** Read in a worker (the default where there is one); false reads on the page, a batch at a time. */
	worker?: boolean
}

/** How long a part should take to go in and be drawn: well inside a frame, leaving room for the rest. */
const PART_MS = 12
/** The first part's rows: few, so the view draws something at once. */
const FIRST_PART = 500
/** The fewest and most rows a part holds, whatever the last one cost. */
const MIN_PART = 100
const MAX_PART = 20_000

const nextFrame = () => new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)))
const afterTask = () => new Promise<void>((r) => setTimeout(r, 0))

function workerFor(): Worker | null {
	if (typeof Worker === 'undefined') return null
	try {
		return new Worker(new URL('./read-rows.worker.ts', import.meta.url), { type: 'module' })
	} catch {
		return null
	}
}

/**
 * Loads the rows in `files` into `into`, in parts, and resolves with how many there were once the
 * last part is in. The source is `loading`, with `total` set, from the start until then, or until
 * a problem, which rejects: the rows in so far stay.
 */
export async function loadRows(into: RowSink, files: string | RowFile | (string | RowFile)[], options: LoadRowsOptions = {}): Promise<number> {
	const list = (Array.isArray(files) ? files : [files]).map((f): RowFile => {
		const file = typeof f === 'string' ? { url: f } : f
		return { ...file, url: typeof location === 'undefined' ? file.url : new URL(file.url, location.href).href }
	})
	const counted = list.every((f) => typeof f.rows === 'number') ? list.reduce((n, f) => n + f.rows!, 0) : null
	into.total = options.total ?? counted
	into.loading = true

	const queue: MemoryRow[][] = []
	let read = false
	let problem: unknown = null
	let wake: (() => void) | null = null
	const arrived = () => {
		wake?.()
		wake = null
	}
	const take = (rows: MemoryRow[]) => {
		queue.push(rows)
		arrived()
	}
	const fail = (err: unknown) => {
		problem ??= err
		arrived()
	}
	const signal = options.signal
	const worker = options.worker === false ? null : workerFor()
	const stop = () => {
		worker?.terminate()
		fail(signal?.reason ?? new Error('Stopped'))
	}
	signal?.addEventListener('abort', stop, { once: true })
	if (worker) {
		worker.onmessage = (e: MessageEvent<FromWorker>) => {
			const m = e.data
			if ('rows' in m) take(m.rows as MemoryRow[])
			else if ('error' in m) fail(new Error(m.error))
			else (read = true), arrived()
		}
		worker.onerror = (e) => fail(new Error(e.message || 'The worker reading the rows failed'))
		worker.postMessage({ files: list } satisfies ToWorker)
	} else
		readRows(list, take, signal).then(
			() => ((read = true), arrived()),
			fail,
		)

	let count = 0
	let size = FIRST_PART
	try {
		for (;;) {
			if (problem) throw problem
			if (!queue.length) {
				if (read) break
				await new Promise<void>((r) => (wake = r))
				continue
			}
			await nextFrame()
			if (problem) throw problem
			const part: MemoryRow[] = []
			while (queue.length && part.length < size) {
				const head = queue[0]
				const room = size - part.length
				if (head.length <= room) part.push(...queue.shift()!)
				else (part.push(...head.slice(0, room)), (queue[0] = head.slice(room)))
			}
			const t0 = performance.now()
			into.put(options.prepare ? part.map(options.prepare) : part)
			// What the part cost the page, the drawing it set off included.
			await afterTask()
			const spent = Math.max(1, performance.now() - t0)
			count += part.length
			size = Math.round(Math.min(MAX_PART, Math.max(MIN_PART, (part.length / spent) * PART_MS)))
		}
	} finally {
		signal?.removeEventListener('abort', stop)
		worker?.terminate()
		into.loading = false
		// Every row is in: the count is the rows' own again, and follows any added or deleted.
		into.total = null
	}
	return count
}
