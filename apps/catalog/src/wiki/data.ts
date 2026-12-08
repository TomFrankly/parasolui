/**
 * The museum data the sample pages are made from, as the dev server serves it (scripts/museum.mjs,
 * `/__catalog/museum/<file>`): Project Gutenberg's art books (books.json) and the works from The
 * Met's open-access collection whose pages quote them (artworks.json), each with a passage of its
 * book (bodies.json, loaded when a passage is first opened). Plus the few facts every page shares
 * (names, addresses, page ids).
 */

/** A book, from books.json. `works` are the artworks (by id) whose pages quote it, one passage each. */
export type Book = {
	id: number
	title: string
	author: string
	link: string
	/** The year it first came out, when it's known (FIRST_PUBLISHED). */
	year: number | null
	/** The words quoted from it across its passages. */
	words: number
	works: number[]
}

/** A work of art, from artworks.json: the plate a passage of its book is shown with. */
export type Artwork = {
	id: number
	title: string
	/** Its picture and the picture's thumbnail, served under BASE. */
	image: string
	thumb: string
	/** Its maker (`artist:<id>`), null when unknown. */
	artist: string | null
	/** Its department's slug (`the-american-wing`). */
	department: string
	/** Its subjects' slugs (`portraits`). */
	tags: string[]
	date: string | null
	medium: string | null
	/** The words its page quotes from its book. */
	words: number
}

/** The data the pages are made from: every book, and the works that hold their passages. */
export type Library = { books: Book[]; works: Artwork[] }

/** Where the dev server serves the data. */
export const BASE = '/__catalog/museum'

/** When each book (by its Gutenberg number) first came out; books.json doesn't say. */
export const FIRST_PUBLISHED: Record<number, number> = {
	174: 1890,
	2074: 1860,
	2176: 1778,
	2181: 1860,
	2398: 1873,
	5000: 1883,
	16917: 1914,
	25326: 1550,
	25759: 1550,
	26860: 1550,
	28420: 1550,
	28421: 1550,
	29907: 1843,
	30755: 1853,
	35898: 1849,
}

type Row = { id: string; values: Record<string, unknown> }
const rows = (json: unknown): Row[] => (json as { rows?: Row[] })?.rows ?? []
const after = (ref: unknown) => (typeof ref === 'string' ? ref.slice(ref.indexOf(':') + 1) : '')
/** A picture's address under BASE (the build writes `./data/…`; the dev server rewrites it, a file read in a test doesn't). */
export const pic = (src: string, base = BASE) => src.replace(/^\.\/data\//, `${base}/`)

/** books.json's rows as books. */
export function booksFrom(json: unknown): Book[] {
	return rows(json).map(({ id, values: v }) => ({
		id: Number(id),
		title: String(v.name),
		author: String(v.author),
		link: String(v.link),
		year: FIRST_PUBLISHED[Number(id)] ?? null,
		words: Number(v.words ?? 0),
		works: ((v.works as string[] | undefined) ?? []).map((w) => Number(after(w))),
	}))
}

/** artworks.json's rows as works. */
export function worksFrom(json: unknown): Artwork[] {
	return rows(json).map(({ id, values: v }) => {
		const image = (v.image ?? {}) as { src?: string; thumb?: string }
		return {
			id: Number(id),
			title: String(v.name),
			image: pic(image.src ?? ''),
			thumb: pic(image.thumb ?? image.src ?? ''),
			artist: (v.artist as string | null | undefined) ?? null,
			department: after(v.department),
			tags: ((v.tags as string[] | undefined) ?? []).map(after),
			date: (v.date as string | null | undefined) ?? null,
			medium: (v.medium as string | null | undefined) ?? null,
			words: Number(v.words ?? 0),
		}
	})
}

/** `female-nudes` → `Female Nudes`. */
export const words = (slug: string) => slug.replace(/(^|-)([a-z])/g, (_, d: string, ch: string) => (d ? ' ' : '') + ch.toUpperCase())
/** `12,345`. */
export const count = (n: number) => n.toLocaleString('en-US')
/** An author's surname, what the library shelves by: `Sir Joshua Reynolds` → `Reynolds`. */
export const surname = (author: string) => author.split(' ').at(-1) ?? author
/** `Giorgio Vasari` → `giorgio-vasari`, for an author's page id. */
export const slug = (s: string) =>
	s
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')

/** The series a book belongs to and its number in it (`…, Vol. 2`, `…, Volume 1`), or null. */
export function seriesOf(title: string): { name: string; n: number } | null {
	const m = /^(.*?),?\s+(?:Vol\.|Volume)\s*(\d+)$/i.exec(title)
	return m ? { name: m[1], n: Number(m[2]) } : null
}

/** The books of a book's series, first volume first: the book alone when it's in none. */
export function volumesOf(book: Book, books: Book[]): Book[] {
	const own = seriesOf(book.title)
	if (!own) return [book]
	return books.filter((b) => b.author === book.author && seriesOf(b.title)?.name === own.name).sort((x, y) => seriesOf(x.title)!.n - seriesOf(y.title)!.n)
}

/** A book's subjects, the most common across its works first: `[slug, works]`. */
export function subjectsOf(book: Book, works: Map<number, Artwork>): [string, number][] {
	const n = new Map<string, number>()
	for (const id of book.works) for (const t of works.get(id)?.tags ?? []) n.set(t, (n.get(t) ?? 0) + 1)
	return [...n].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
}

/** The authors, by surname, each with their books by title. */
export function authorsOf(books: Book[]): { name: string; books: Book[] }[] {
	const by = new Map<string, Book[]>()
	for (const b of books) by.set(b.author, [...(by.get(b.author) ?? []), b])
	return [...by]
		.map(([name, list]) => ({ name, books: list.sort((x, y) => x.title.localeCompare(y.title, 'en', { numeric: true })) }))
		.sort((x, y) => surname(x.name).localeCompare(surname(y.name)) || x.name.localeCompare(y.name))
}

/** Page ids. They're the pages' addresses (`#/pages/<id>`) and the keys their edits are kept under. */
export const ids = {
	wiki: 'wiki',
	sampler: 'block-sampler',
	/** The Block sampler's page block's page. */
	samplerPage: 'block-sampler-page',
	media: 'media',
	soon: 'coming-soon',
	author: (name: string) => `author-${slug(name)}`,
	book: (id: number) => `book-${id}`,
	volumes: (id: number) => `book-${id}-volumes`,
	/** A later volume in one book's Volumes page: `book-1-vol-3` is volume 3 under volume 1's. */
	volume: (root: number, id: number) => `book-${root}-vol-${id}`,
	passage: (work: number) => `passage-${work}`,
	about: (id: number) => `book-${id}-about`,
}
/** A mention of another page, as the page editor keeps it. */
export const pageMention = (id: string) => `page:${id}`
