/**
 * The sample pages' tree, made from the museum data: a Notion-style workspace whose pages nest
 * without limit. Only the tree is made up front (ids, titles, icons, covers); a page's text is made
 * when it's opened (generate.ts), and a passage's text is loaded then too.
 *
 *   Art Library
 *     Clive Bell … Oscar Wilde              one per author, by surname
 *       Lives of the … Vol. 1 …             each of their books, by title
 *         Volumes                           when it's one of a series
 *           Vol. 2                          the volumes after it, nested one inside the next
 *             Vol. 3
 *         Madonna and Child …               a passage of the book, with a work from The Met
 *         About this copy
 *     Block sampler, Media, Coming soon
 *
 * Pure: the same data makes the same tree. Every one is a `page` node of Parasol UI's node tree
 * (@parasolui/tree), ordered by fractional keys; what the page is about is its `role`. Child pages are
 * kept in the tree; a page's text places each one as a page block, in the same order.
 */
import { keysBetween, type NodeIcon, type TreeNode } from '@parasolui/tree'
import { authorsOf, ids, volumesOf, type Artwork, type Book, type Library } from './data'

/** What a sample page is about, which picks the text it's made with (generate.ts). */
export type PageRole = 'wiki' | 'author' | 'book' | 'volumes' | 'volume' | 'passage' | 'about' | 'sampler' | 'inside' | 'media' | 'soon' | 'blank'

export type PageNode = TreeNode & {
	role: PageRole
	/**
	 * The page's own icon, shown in its header, its sidebar row, breadcrumbs and page blocks: a Lucide
	 * name for the sample pages, a picture of a work for a book's or a passage's; changed or removed
	 * from the page's header (an icon value, @parasolui/ui/icon-value).
	 */
	icon?: NodeIcon
	/** The book it's about, by Gutenberg number (for a passage, the work it's shown with). */
	ref?: number
	/** The book a volume page belongs to (whose Volumes page it's under), or a passage's book. */
	root?: number
	/** An author page's author. */
	author?: string
}

type Draft = Omit<PageNode, 'order'>

/** Every page, parents before their children, children in order (their `order` keys spread evenly). */
export function buildTree(lib: Library): PageNode[] {
	const drafts = draftTree(lib)
	const count = new Map<string | null, number>()
	for (const n of drafts) count.set(n.parent, (count.get(n.parent) ?? 0) + 1)
	const keys = new Map([...count].map(([parent, n]) => [parent, keysBetween(null, null, n)]))
	const used = new Map<string | null, number>()
	return drafts.map((n) => {
		const at = used.get(n.parent) ?? 0
		used.set(n.parent, at + 1)
		return { ...n, order: keys.get(n.parent)![at] }
	})
}

/** The work a book's pictures come from: its first passage's. */
export const plateOf = (book: Book, works: Map<number, Artwork>): Artwork | undefined => works.get(book.works.find((w) => works.has(w)) ?? -1)

function draftTree({ books, works: list }: Library): Draft[] {
	const works = new Map(list.map((w) => [w.id, w]))
	const first = books.map((b) => plateOf(b, works)).find(Boolean)
	const out: Draft[] = [{ id: ids.wiki, parent: null, title: 'Art Library', kind: 'page', role: 'wiki', icon: 'lucide:book-open', cover: first?.image }]
	for (const a of authorsOf(books)) {
		const cover = a.books.map((b) => plateOf(b, works)).find(Boolean)
		out.push({ id: ids.author(a.name), parent: ids.wiki, title: a.name, kind: 'page', role: 'author', icon: 'lucide:user', author: a.name, cover: cover?.image })
		for (const b of a.books) out.push(...bookPages(b, ids.author(a.name), books, works))
	}
	out.push(
		{ id: ids.sampler, parent: ids.wiki, title: 'Block sampler', kind: 'page', role: 'sampler', icon: 'lucide:blocks' },
		{ id: ids.samplerPage, parent: ids.sampler, title: 'A page inside', kind: 'page', role: 'inside', icon: 'lucide:file-text' },
		{ id: ids.media, parent: ids.wiki, title: 'Media', kind: 'page', role: 'media', icon: 'lucide:image' },
		{ id: ids.soon, parent: ids.wiki, title: 'Coming soon', kind: 'page', role: 'soon', icon: 'lucide:hourglass' },
	)
	return out
}

function bookPages(book: Book, parent: string, books: Book[], works: Map<number, Artwork>): Draft[] {
	const plate = plateOf(book, works)
	const out: Draft[] = [{ id: ids.book(book.id), parent, title: book.title, kind: 'page', role: 'book', icon: plate && picIcon(plate.thumb, book.title), cover: plate?.image, ref: book.id }]
	const series = volumesOf(book, books)
	if (series.length > 1) {
		out.push({ id: ids.volumes(book.id), parent: ids.book(book.id), title: 'Volumes', kind: 'page', role: 'volumes', icon: 'lucide:library', ref: book.id })
		// The volumes after it, each inside the one before.
		let under = ids.volumes(book.id)
		for (const v of series.slice(series.indexOf(book) + 1)) {
			const p = plateOf(v, works)
			out.push({ id: ids.volume(book.id, v.id), parent: under, title: v.title, kind: 'page', role: 'volume', icon: p && picIcon(p.thumb, v.title), ref: v.id, root: book.id })
			under = ids.volume(book.id, v.id)
		}
	}
	for (const w of book.works) {
		const work = works.get(w)
		if (work) out.push({ id: ids.passage(w), parent: ids.book(book.id), title: work.title, kind: 'page', role: 'passage', icon: picIcon(work.thumb, work.title), ref: w, root: book.id })
	}
	out.push({ id: ids.about(book.id), parent: ids.book(book.id), title: 'About this copy', kind: 'page', role: 'about', icon: 'lucide:info', ref: book.id })
	return out
}

/** A work's picture as a page icon. */
const picIcon = (src: string, title: string): NodeIcon => ({ type: 'picture', src, title })
