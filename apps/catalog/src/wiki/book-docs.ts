/**
 * The text of a book's pages: its own page, its Volumes page and the volumes under it, its passages
 * and About this copy. Each is a pure function of the data, so a page reads the same every time
 * until it's edited.
 */
import { authorsOf, count, ids, pageMention, subjectsOf, volumesOf, words, type Artwork, type Book } from './data'
import { a, at, b, bullet, c, code, doc, h, hr, i, img, num, p, quote, s, sub, todo, u, type Inline, type Json } from './pm'

/** What a book's pages read besides the book: every book (for its series and its neighbors) and the works by id. */
export type Shelf = { books: Book[]; works: Map<number, Artwork> }

const mentionOf = (book: Book): Inline => at(pageMention(ids.book(book.id)), book.title)
const authorMention = (book: Book): Inline => at(pageMention(ids.author(book.author)), book.author)
const list = (books: Book[]): Inline[] => books.flatMap((x, n) => [n ? ', ' : '', mentionOf(x)])
const passages = (book: Book, shelf: Shelf) => book.works.map((w) => shelf.works.get(w)).filter((w): w is Artwork => !!w)

/** The series as nested bullets, each volume a chip inside the one before; this book's in bold. */
export function seriesList(book: Book, shelf: Shelf): Json[] {
	return volumesOf(book, shelf.books).map((v, n) => bullet(v.id === book.id ? b(v.title) : mentionOf(v), n))
}

/** The volume page inside `from`'s: the next volume of `root`'s series, as a page block (tree.ts nests them the same way). */
const volumeBlocks = (root: Book, from: Book, shelf: Shelf): Json[] => {
	const series = volumesOf(root, shelf.books)
	const next = series[series.indexOf(from) + 1]
	return next ? [sub(ids.volume(root.id, next.id), next.title)] : []
}

/** A bar of █ for a passage's length, one for every 250 words. */
const bar = (n: number) => '█'.repeat(Math.round(n / 250)) || '▏'

export function wordsTable(book: Book, shelf: Shelf): string {
	const rows = passages(book, shelf).map((w) => `${w.title.slice(0, 24).padEnd(24)} ${count(w.words).padStart(6)}  ${bar(w.words)}`)
	return [...rows, `${'Total'.padEnd(24)} ${count(book.words).padStart(6)}`].join('\n')
}

/** The other books by the same author, and by others on this one's main subject. */
function related(book: Book, shelf: Shelf): { same: Book[]; subject: string | null; near: Book[] } {
	const same = shelf.books.filter((x) => x.author === book.author && x.id !== book.id)
	const subject = subjectsOf(book, shelf.works)[0]?.[0] ?? null
	const near = subject ? shelf.books.filter((x) => x.author !== book.author && subjectsOf(x, shelf.works).slice(0, 3).some(([t]) => t === subject)) : []
	return { same, subject, near }
}

/** A row of the book's properties table: the property's name, then its value. */
const prop = (name: string, value: string): Json => ({ type: 'table_row', content: [{ type: 'table_header', content: [p(name)] }, { type: 'table_cell', content: [p(value)] }] })

export function bookDoc(book: Book, shelf: Shelf): Json {
	const works = passages(book, shelf)
	const plate = works[0]
	const subjects = subjectsOf(book, shelf.works)
	const series = volumesOf(book, shelf.books)
	const { same, subject, near } = related(book, shelf)
	return doc(
		plate && img(plate.image, `${plate.title}, the first plate`),
		h(1, 'Title page'),
		p(b(book.title), ', by ', authorMention(book), ...(book.year ? [', first published in ', u(String(book.year))] : []), '. Project Gutenberg number ', c(String(book.id)), '. This copy quotes ', u(`${count(book.words)} words`), ' of it in ', String(works.length), ' passages.'),
		p('It is ', s('under copyright'), ' in the public domain, so anyone can read and share it.'),
		{ type: 'table', content: [prop('Author', book.author), prop('Year', book.year ? String(book.year) : 'Unknown'), prop('Subjects', subjects.slice(0, 4).map(([t]) => words(t)).join(', ') || 'None'), prop('Passages', String(works.length))] },
		h(2, 'From the book'),
		quote(p(i(book.title), ', by ', book.author, '. Each passage inside this page sits beside a work from The Met.')),
		h(2, 'Subjects'),
		subjects.length ? subjects.slice(0, 6).map(([t, n]) => bullet([b(words(t)), ` (${n})`])) : p(i('None of its works has a subject.')),
		h(2, 'Plates'),
		works.map((w) => bullet(w.artist ? w.title : [w.title, ' ', i('(maker unknown)')])),
		h(2, 'Numbers'),
		num(['Passages: ', b(String(works.length))]),
		num(['Words quoted: ', b(count(book.words))]),
		num(['Longest passage: ', b(count(Math.max(0, ...works.map((w) => w.words)))), ' words']),
		h(3, 'At a glance'),
		code(wordsTable(book, shelf)),
		hr(),
		h(2, 'To do'),
		todo('Read the first passage', book.id % 3 === 0),
		series.length > 1 && series.at(-1) !== book && todo('Go on to the next volume', book.id % 2 === 0),
		todo('Look at every plate', true),
		todo('Finish the book', book.id % 5 === 0),
		series.length > 1 && [h(2, 'The series'), ...seriesList(book, shelf)],
		(same.length > 0 || near.length > 0) && h(2, 'Related'),
		same.length > 0 && bullet(['More by ', book.author, ': ', ...list(same)]),
		near.length > 0 && bullet(['Also on ', words(subject!).toLowerCase(), ': ', ...list(near)]),
		hr(),
		h(2, 'Links'),
		p(a('Project Gutenberg', book.link), ' · ', a('Plain text', `${book.link}.txt.utf-8`), ' · last read ', at('date:today', 'Today')),
		h(2, 'Contents'),
		series.length > 1 && sub(ids.volumes(book.id), 'Volumes'),
		works.map((w) => sub(ids.passage(w.id), w.title)),
		sub(ids.about(book.id), 'About this copy'),
	)
}

export function volumesDoc(book: Book, shelf: Shelf): Json {
	const series = volumesOf(book, shelf.books)
	const n = series.indexOf(book)
	const before = series[n - 1]
	const next = series[n + 1]
	return doc(
		p(b(book.title), ' is volume ', String(n + 1), ' of ', String(series.length), '. The pages inside this one follow the series on from here, one volume inside the next.'),
		h(2, 'The whole series'),
		seriesList(book, shelf),
		h(2, 'This volume'),
		bullet(['Follows: ', before ? mentionOf(before) : i('nothing, it’s the first volume')]),
		bullet(['Followed by: ', next ? mentionOf(next) : i('nothing, it’s the last volume')]),
		next && [h(2, 'Next'), ...volumeBlocks(book, book, shelf)],
	)
}

/** A volume under a book's Volumes page: what it follows, a picture, and a way to its own page. */
export function volumeDoc(vol: Book, root: Book, shelf: Shelf): Json {
	const series = volumesOf(root, shelf.books)
	const before = series[series.indexOf(vol) - 1]
	const next = series[series.indexOf(vol) + 1]
	const plate = passages(vol, shelf)[0]
	return doc(
		plate && img(plate.thumb, plate.title),
		p(b(vol.title), ' follows ', before ? mentionOf(before) : '?', '. Its own page: ', mentionOf(vol), '.'),
		quote(p(`${count(vol.words)} words in ${vol.works.length} passages.`)),
		next ? p('The series goes on with ', mentionOf(next), ': open the page inside this one.') : p(i('This is the last volume.')),
		volumeBlocks(root, vol, shelf),
	)
}

/**
 * A passage's page: its work's picture, then the work's page from bodies.json (what the work is,
 * then the passage of the book with its headings, quotes and the work's other views). Its mentions
 * of an artist, a department or a subject aren't pages here, so they're plain text. Without the
 * page yet (bodies.json loads when the first passage opens; false: it couldn't), a line says so.
 */
export function passageDoc(work: Artwork, book: Book | undefined, body: Json | null | false): Json {
	if (body === false) return doc(p('The passage', ...(book ? [' from ', mentionOf(book)] : []), ' isn’t on this computer.'))
	if (!body) return doc(p('Loading the passage', ...(book ? [' from ', mentionOf(book)] : []), '…'))
	return doc(img(work.image, work.title), (body.content ?? []).map(local))
}

/** A block of a passage as this wiki shows it: a mention of what has no page here as text, a picture with only the attributes the editor keeps. */
function local(node: Json): Json {
	if (node.type === 'mention' && !String(node.attrs?.id).startsWith('page:')) return { type: 'text', text: String(node.attrs?.label ?? '') }
	if (node.type === 'image') return { ...node, attrs: { src: String(node.attrs?.src ?? ''), alt: String(node.attrs?.alt ?? '') } }
	return node.content ? { ...node, content: node.content.map(local) } : node
}

export function aboutDoc(book: Book, shelf: Shelf): Json {
	const theirs = authorsOf(shelf.books).find((x) => x.name === book.author)?.books ?? [book]
	return doc(
		p('Read all of ', b(book.title), ' free at ', a('Project Gutenberg', book.link), '. These pages quote it ', i('in part'), ', beside works from The Met’s open-access collection.'),
		h(2, 'This copy'),
		bullet(['Author: ', authorMention(book)]),
		bullet(['First published: ', book.year ? String(book.year) : i('unknown')]),
		bullet(['Words quoted: ', b(count(book.words))]),
		bullet(['Books by this author here: ', String(theirs.length)]),
		h(2, 'Before you start'),
		todo(['Download the ', book.words > 90_000 ? 'EPUB, it’s a long one' : 'plain text']),
		todo('Find a quiet room', book.id % 4 === 0),
		todo(['Look up ', book.author], book.id % 2 === 1),
	)
}
