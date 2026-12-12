/**
 * Rows' page text (bench v2 keeps a row's long text, an artwork's description or a book's summary,
 * out of the rows, in files of `PageText.rows` rows each): fetched a file at a time as a row's page
 * or hover card asks for it, then kept. The bench's Store and the landing page's Data views section
 * both read it through this.
 */
import { fileProblems, pageTextFile, type Index, type Manifest } from './bench-files'
import type { Collection } from './schema'

/** A page-text file that failed is fetched again when its page opens this long after: drawing the failure doesn't refetch it. */
const TEXT_RETRY_MS = 2000

export class PageTexts {
	/** Bumps as page text comes in, so a hover card waiting for its text shows it. */
	loaded = $state(0)
	#base: string
	#index: () => Index | null
	#entries: () => ReadonlyMap<string, Manifest['entries'][number]> | undefined
	#problem: (text: string) => void
	/** Each row's place in its collection, for a collection with page text: which file holds its text. */
	#pos = new Map<string, Map<string, number>>()
	#files = new Map<string, Promise<void>>()
	#in = new Set<string>()
	#failed = new Map<string, { message: string; at: number }>()
	#text = new Map<string, Record<string, unknown>>()

	/** `entries` (manifest.json's): each file is checked against them, and `problem` hears what doesn't match. */
	constructor(base: string, index: () => Index | null, o: { entries?: () => ReadonlyMap<string, Manifest['entries'][number]>; problem?: (text: string) => void } = {}) {
		this.#base = base
		this.#index = index
		this.#entries = o.entries ?? (() => undefined)
		this.#problem = o.problem ?? (() => {})
	}

	/** A collection's rows, in its order (or its first rows, in order): where each row's text is. */
	place(c: Collection, rows: readonly { id: string }[]) {
		if (this.has(c)) this.#pos.set(c.key, new Map(rows.map((r, i) => [r.id, i])))
	}

	has(c: Collection): boolean {
		return !!this.#index()?.files[c.key]?.pageText
	}

	#file(c: Collection, row: string): string | undefined {
		const t = this.#index()?.files[c.key]?.pageText
		const at = this.#pos.get(c.key)?.get(row)
		return t && at != null ? pageTextFile(t, at) : undefined
	}

	/** A row's page text: undefined while it isn't in, null when it has none (or none could be fetched). */
	of(c: Collection, row: string): Record<string, unknown> | null | undefined {
		void this.loaded
		const file = this.#file(c, row)
		if (!file) return null
		if (!this.#in.has(file)) return undefined
		return this.#text.get(`${c.key}\u0000${row}`) ?? null
	}

	problem(c: Collection, row: string): string | undefined {
		const file = this.#file(c, row)
		return file ? this.#failed.get(file)?.message : undefined
	}

	/** Whether a row's page text failed long enough ago to fetch it again as the page opens. */
	retryable(c: Collection, row: string): boolean {
		const file = this.#file(c, row)
		const failed = file ? this.#failed.get(file) : undefined
		return !!failed && performance.now() - failed.at >= TEXT_RETRY_MS
	}

	/** Fetches the file holding a row's page text, once (`again`: once more, if it failed), with the rows it shares the file with. */
	fetch(c: Collection, row: string, again = false): Promise<void> {
		const file = this.#file(c, row)
		if (!file) return Promise.resolve()
		if (again && this.#failed.has(file)) {
			this.#failed.delete(file)
			this.#in.delete(file)
			this.#files.delete(file)
		}
		let wait = this.#files.get(file)
		if (!wait) this.#files.set(file, (wait = this.#fetch(c, file)))
		return wait
	}

	async #fetch(c: Collection, file: string) {
		try {
			const res = await fetch(`${this.#base}/${file}`)
			if (!res.ok) throw new Error(String(res.status))
			const bytes = await res.arrayBuffer()
			const entries = this.#entries()
			if (entries) for (const p of await fileProblems(file, entries.get(file), bytes)) this.#problem(p)
			const data = JSON.parse(new TextDecoder().decode(bytes)) as { rows?: Record<string, Record<string, unknown>> }
			for (const [id, values] of Object.entries(data.rows ?? {})) {
				c.prepare?.(values)
				this.#text.set(`${c.key}\u0000${id}`, values)
			}
		} catch (e) {
			this.#failed.set(file, { message: (e as Error).message, at: performance.now() })
		}
		this.#in.add(file)
		this.loaded++
	}
}
