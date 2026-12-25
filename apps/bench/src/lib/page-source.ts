/**
 * A bench collection's rows as a read-only source whose rows have pages (page.ts's bodyOf): a
 * row's page text is fetched as its page opens, a book's full text after it, and a video's page
 * starts with its player's card. A preview of a row's page (a card's or a list row's Page content)
 * reads `previewBody`: the page text (a book's summary, an artwork's description), never a book's
 * full text, so a screen of book cards fetches no .txt. The bench's BenchSource and the landing page's Data views section
 * both show their rows through this.
 */
import { untrack } from 'svelte'
import { MemorySource, type MemoryRow } from '@parasolui/views'
import type { Field } from '@parasolui/views/core'
import type { Collection } from './schema'
import type { PageTexts } from './page-text.svelte'
import { bookParagraphs } from './bench-files'
import { bodyOf, heading, LOADING_TEXT, para, type Node, type PageState } from './page'

/** What a row's page can't show yet because what links to it hasn't loaded (the bench's Store); none by default. */
export type LinkState = (c: Collection, values: Record<string, unknown>) => Pick<PageState, 'quakes' | 'unloaded'>

/**
 * A row's place, looked for outward from `near`: the next row's page and the cards drawn together are
 * beside the last one found, and looking through all 500,000 takes a few ms, where an index of them
 * for the one page opened took 55. -1: no such row.
 */
export function placeOf(rows: readonly { id: string }[], id: string, near: number): number {
	const from = Math.min(Math.max(near, 0), rows.length - 1)
	for (let up = from, down = from + 1; up >= 0 || down < rows.length; up--, down++) {
		if (up >= 0 && rows[up].id === id) return up
		if (down < rows.length && rows[down].id === id) return down
	}
	return -1
}

export class PageSource extends MemorySource {
	readonly collection: Collection
	readonly texts: PageTexts
	/** The row pages' editor services (DataSource's): a video page's player and card, say. */
	editorServices?: object
	#links: LinkState
	constructor(texts: PageTexts, c: Collection, fields: Field[], rows: MemoryRow[], links: LinkState = () => ({})) {
		super(fields, rows)
		this.texts = texts
		this.collection = c
		this.#links = links
		this.can = { edit: false, moveRows: false, editFields: false, undo: false, addRow: false }
		this.removeRows = undefined as never
	}
	#books = new Set<string>()
	#pages = new Set<string>()
	/** Rows whose page said what it links to hadn't loaded: their page is made again once it has. */
	waiting = new Set<string>()
	/** The row last asked for, its place, and the data it was found in: a page asks for its row several times as it opens. */
	#last: { data: MemoryRow[]; id: string; at: number } | null = null
	/** The row's data, not its cells: a film's `video` isn't a field it shows. */
	values(row: string): Record<string, unknown> {
		const data = this.data
		if (this.#last?.data !== data || this.#last.id !== row) this.#last = { data, id: row, at: untrack(() => placeOf(data, row, this.#last?.at ?? 0)) }
		return data[this.#last.at]?.values ?? {}
	}
	/** The row's page as it stands now: its values, its page text when in, and what is still loading (`preview`: for previewBody). */
	page(row: string, preview = false): Node | null {
		const c = this.collection
		const values = this.values(row)
		const text = this.texts.of(c, row)
		const state: PageState = { textPending: text === undefined && this.texts.has(c), textFailed: this.texts.problem(c, row), preview, ...this.#links(c, values) }
		if (!preview && (state.quakes || state.unloaded)) this.waiting.add(row)
		return bodyOf(c, (f) => values[f] ?? text?.[f], state)
	}
	/** Read as a row's page opens: nothing is fetched for a row until then. */
	override body(row: string) {
		const c = this.collection
		if (this.texts.retryable(c, row)) void this.#loadPage(row, true)
		const own = super.body(row)
		if (own) return own
		const doc = this.page(row)
		if (this.texts.has(c) && this.texts.of(c, row) === undefined) void this.#loadPage(row)
		else this.#loadBook(row, doc)
		return doc
	}
	/**
	 * Read by a preview (a card's or a list row's Page content): the page as it opens, its page text
	 * fetched (a small file shared by many rows) but never a book's full text, which only an open
	 * page loads. A page already opened shows as it is now.
	 */
	previewBody(row: string) {
		const own = super.body(row)
		if (own) return own
		const c = this.collection
		if (this.texts.has(c) && this.texts.of(c, row) === undefined) void this.texts.fetch(c, row)
		return this.page(row, true)
	}
	async #loadPage(row: string, again = false) {
		if (this.#pages.has(row) && !again) return
		this.#pages.add(row)
		const wait = this.texts.fetch(this.collection, row, again)
		if (again) {
			// Not while the page is being drawn: say it's loading once this call has returned.
			await Promise.resolve()
			this.setBody(row, this.page(row))
		}
		await wait
		const doc = this.page(row)
		if (doc) this.setBody(row, doc)
		this.#loadBook(row, doc)
	}
	#loadBook(row: string, doc: Node | null) {
		const text = (this.values(row).text as { src?: string } | null)?.src
		if (doc && text && this.collection.key === 'books') void this.#loadText(row, text, doc)
	}
	async #loadText(row: string, src: string, doc: Node) {
		if (this.#books.has(row)) return
		this.#books.add(row)
		const before = (doc.content ?? []).filter((n) => n.content?.[0]?.text !== LOADING_TEXT && n.content?.length)
		let rest: Node[]
		try {
			const res = await fetch(src)
			if (!res.ok) throw new Error(String(res.status))
			const paras = bookParagraphs(await res.text())
			rest = [heading('Full text'), ...paras.flatMap(para)]
		} catch (e) {
			rest = para(`Couldn’t load the full text (${(e as Error).message}).`)
		}
		this.setBody(row, { type: 'doc', content: [...before, ...rest] })
	}
}
