/**
 * The text of the wiki's own pages: the home page, a page per author, the Block sampler (one of
 * every block and mark, each labeled), Media, and Coming soon (the blocks the editor will get, so
 * their samples can go in as they land).
 */
import { authorsOf, count, ids, pageMention, subjectsOf, words, type Artwork, type Book, type Library } from './data'
import { plateOf } from './tree'
import { a, at, b, br, bullet, c, callout, code, iconCallout, columns, doc, embed, h, hl, hr, i, img, inlineImg, num, p, quote, s, sub, tc, todo, toggle, u, type Json } from './pm'

const page = (id: string, title: string) => at(pageMention(id), title)
const byId = (lib: Library) => new Map(lib.works.map((w) => [w.id, w]))

export function wikiDoc(lib: Library): Json {
	const authors = authorsOf(lib.books)
	return doc(
		p('A wiki of ', b(String(lib.books.length)), ' art books from ', a('Project Gutenberg', 'https://www.gutenberg.org'), ', each passage shown beside a work from ', a('The Met', 'https://www.metmuseum.org/art/collection'), '’s open-access collection. It shows off the page editor: every page here can be edited, and pages nest inside pages without limit.'),
		p('Edits are kept in this browser. ', i('Reset sample pages'), ' in the ⋯ menu puts every page back.'),
		h(2, 'Authors'),
		authors.map((x) => sub(ids.author(x.name), x.name)),
		h(2, 'About the editor'),
		sub(ids.sampler, 'Block sampler'),
		sub(ids.media, 'Media'),
		sub(ids.soon, 'Coming soon'),
		h(2, 'Getting started'),
		todo('Open an author and pick a book', true),
		todo('Follow a series three volumes deep'),
		todo('Add a page inside any page with /page'),
		todo('Type / for blocks and @ for pages'),
	)
}

export function authorDoc(name: string, lib: Library): Json {
	const mine = authorsOf(lib.books).find((x) => x.name === name)?.books ?? []
	if (!mine.length) return doc(p('No books by ', name, ' are in the data.'))
	const works = byId(lib)
	const bySubject = new Map<string, Book[]>()
	for (const x of mine) for (const [t] of subjectsOf(x, works).slice(0, 3)) bySubject.set(t, [...(bySubject.get(t) ?? []), x])
	const subjects = [...bySubject.entries()].sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]))
	const all = mine.flatMap((x) => x.works.map((w) => works.get(w)).filter((w): w is Artwork => !!w))
	const longest = [...all].sort((x, y) => y.words - x.words || x.id - y.id).slice(0, 5)
	const years = mine.map((x) => x.year).filter((y): y is number => y !== null)
	const total = mine.reduce((n, x) => n + x.words, 0)
	return doc(
		p(b(name), ' has ', b(String(mine.length)), mine.length === 1 ? ' book' : ' books', ' in this library', ...(years.length ? [', first published ', c(String(Math.min(...years))), ...(years.some((y) => y !== years[0]) ? [' to ', c(String(Math.max(...years)))] : [])] : []), ': each has a page inside this one.'),
		p('Translations and later editions are ', s('listed'), ' ', u('not in this data'), '.'),
		h(2, 'Books'),
		mine.map((x) => sub(ids.book(x.id), x.title)),
		subjects.length > 0 && [h(2, 'By subject'), ...subjects.flatMap(([t, xs]) => [bullet([b(words(t)), ` (${xs.length})`]), ...xs.map((x) => bullet(page(ids.book(x.id), x.title), 1))])],
		hr(),
		h(2, 'Numbers'),
		num(['Books: ', b(String(mine.length))]),
		num(['Passages: ', b(String(all.length))]),
		subjects.length > 0 && num(['Most common subject: ', b(words(subjects[0][0])), ` (${subjects[0][1].length})`]),
		num(['Words quoted: ', b(count(total))]),
		h(3, 'Longest passages'),
		code(longest.map((w) => `${String(w.id).padStart(6)}  ${w.title.slice(0, 28).padEnd(28)} ${count(w.words)}`).join('\n')),
		h(3, 'Read first'),
		longest.slice(0, 3).map((w) => bullet([page(ids.passage(w.id), w.title), w.artist ? [] : [' ', i('(maker unknown)')]].flat())),
	)
}

/** One of every block and mark, each saying what it is. */
export function samplerDoc(lib: Library): Json {
	const book = lib.books[0]
	const works = byId(lib)
	const plate = book && plateOf(book, works)
	const other = lib.works.find((w) => w !== plate)
	return doc(
		p('One of every block and mark the page editor has, each labeled. Type ', c('/'), ' on an empty line for the block menu, or select text for the format bar.'),
		h(1, 'Heading 1'),
		h(2, 'Heading 2'),
		h(3, 'Heading 3'),
		p('Text: a paragraph of plain text.'),
		p('Marks: ', b('Bold'), ', ', i('Italic'), ', ', u('Underline'), ', ', s('Strikethrough'), ', ', c('Code'), ' and a ', a('Link', 'https://www.gutenberg.org'), '.'),
		p('Colors: ', tc('Red text', 'red'), ', ', tc('Blue text', 'blue'), ', a ', hl('Yellow highlight', 'yellow'), ' and a ', hl('Green highlight', 'green'), '.'),
		{ ...p('Block color, here a purple background (the block menu’s Color).'), attrs: { color: 'purple_background' } },
		p('Mentions: a page, ', book ? page(ids.book(book.id), book.title) : page(ids.media, 'Media'), ', and a date, ', at('date:today', 'Today'), '.'),
		p('Line break: this line', br(), 'goes on after Shift+Enter.'),
		h(2, 'Lists'),
		bullet('Bulleted list'),
		bullet('Nested bullet', 1),
		bullet('Nested again', 2),
		num('Numbered list'),
		num('Second item'),
		num('Nested number', 1),
		todo('To-do list'),
		todo('Done to-do', true),
		todo('Nested to-do', false, 1),
		h(2, 'Quote'),
		quote(p('Quote: a passage set apart from the text around it.')),
		h(2, 'Toggle'),
		toggle('Toggle: click the arrow to open it', p('The blocks inside show while it’s open. Type ', c('/toggle'), ' or press ', c('⌘⌥7'), '; ', c('⌘↵'), ' in its first line opens and closes it.'), toggle('A toggle inside a toggle', p('Vasari’s Lives came out in 1550.'))),
		h(2, 'Callout'),
		callout(null, p('Callout: type ', c('/callout'), '. The block menu’s ', b('Show icon'), ' and ', b('Show kind'), ' add an icon and a kind; its ', b('Color'), ' gives it a background.')),
		iconCallout('lucide:info', p('An icon alone sits at the left. Click it to pick another.')),
		callout('tip', p('With a kind, its name goes on top. Click ', b('Tip'), ' to change it.')),
		callout('warning', p('Old bindings crack when they’re opened flat.'), bullet('Use a book cradle'), bullet('Turn pages from the corner')),
		h(2, 'Code'),
		code('// Code block\nconst book = { title: "Art", author: "Clive Bell", year: 1914 }'),
		h(2, 'Columns'),
		columns(
			{ width: 2, blocks: [p(b('Columns'), ': blocks side by side. Type ', c('/2 columns'), ' or ', c('/3 columns'), ', or drag a block onto another block’s left or right edge.'), bullet('Drag the bar between two columns to resize them'), bullet('Drag every block out of a column and it goes')] },
			plate ? [img(plate.thumb, `${plate.title}, in a column of its own`)] : [p(i('An image goes here.'))],
		),
		h(2, 'Table'),
		p(b('Table'), ': type ', c('/table'), ', or paste one (Markdown, a spreadsheet’s cells, Notion’s). The grips on a cell’s row and column open their menus.'),
		TABLE,
		h(2, 'Divider'),
		hr(),
		h(2, 'Database view'),
		p('A view of a database, with tabs: ', c('/table view'), ' and the like, in an app that has databases. Here, with none, it shows its name and tabs.'),
		{ type: 'database', attrs: { database: 'tasks', title: 'Tasks', default: 'v1' }, content: [{ type: 'database_tab', attrs: { view: 'v1', name: 'Table' } }, { type: 'database_tab', attrs: { view: 'v2', name: 'Board' } }] },
		h(2, 'Image'),
		plate ? img(plate.thumb, `Image: ${plate.title}`) : img('', 'Image'),
		p('Image in a line: ', inlineImg(plate?.thumb ?? '', plate?.title ?? 'A work'), ' sits in the text, and a linked one goes somewhere: ', inlineImg(other?.thumb ?? '', other?.title ?? 'A work', 'https://www.metmuseum.org/art/collection'), '.'),
		h(2, 'Embed'),
		embed(YOUTUBE),
		p(i('Video files and PDFs are coming.')),
		h(2, 'Page'),
		sub(ids.samplerPage, 'A page inside'),
		p(i('Page: a page inside this one. Type '), c('/page'), i(' for a new one; delete the block and the page goes to the trash.')),
		h(2, 'Unsupported block'),
		p('A block from another app that this editor can’t show yet (a footnote) is kept as it is and saved back untouched:'),
		FOOTNOTE,
	)
}

/** The Block sampler's page inside it. */
export function insideDoc(): Json {
	return doc(p('A page inside the ', page(ids.sampler, 'Block sampler'), ': its page block there opens it. Rename it here and the block follows.'))
}

/** A table: a header row, and the number column aligned right. */
const cell = (text: string, header = false, align: string | null = null): Json => ({ type: header ? 'table_header' : 'table_cell', ...(align ? { attrs: { align } } : {}), content: [p(text)] })
const TABLE: Json = {
	type: 'table',
	content: [
		{ type: 'table_row', content: [cell('Year', true, 'right'), cell('Book', true), cell('Author', true)] },
		{ type: 'table_row', content: [cell('1550', false, 'right'), cell('Lives of the Artists'), cell('Giorgio Vasari')] },
		{ type: 'table_row', content: [cell('1849', false, 'right'), cell('The Seven Lamps of Architecture'), cell('John Ruskin')] },
		{ type: 'table_row', content: [cell('1914', false, 'right'), cell('Art'), cell('Clive Bell')] },
	],
}

/** A footnote from another app, which the page editor doesn't have yet (it's kept as it is). */
const FOOTNOTE: Json = {
	type: 'footnote',
	attrs: { id: '1' },
	content: [{ type: 'text', text: 'Vasari wrote the first edition in 1550.' }],
}

/** A public YouTube video that will stay up: the first one ever uploaded. */
export const YOUTUBE = 'https://www.youtube.com/watch?v=jNQXAC9IVRw'

export function mediaDoc(lib: Library): Json {
	const works = byId(lib)
	const plates = lib.books.map((x) => plateOf(x, works)).filter((w): w is Artwork => !!w)
	return doc(
		p('Pictures and video in a page. Drop a picture onto a page, paste one, or type ', c('/image'), '.'),
		h(2, 'Plates'),
		plates.slice(0, 3).map((w) => img(w.image, w.title)),
		h(2, 'Thumbnails'),
		plates.slice(3, 6).map((w) => img(w.thumb, `${w.title}, small`)),
		h(2, 'Video'),
		p('A YouTube, Vimeo or Loom link plays in place:'),
		embed(YOUTUBE),
		hr(),
		p(i('Coming soon: PDFs and uploaded video files.')),
	)
}

/** The blocks the editor will get, as plain text until they exist. */
export function soonDoc(): Json {
	return doc(
		p('Blocks the page editor will get. Each gets a sample in the ', page(ids.sampler, 'Block sampler'), ' when it lands.'),
		bullet([b('Callout'), ': a box around blocks, with an icon or a kind when you want one.']),
		bullet([b('PDF and video file'), ': uploaded files shown in place.']),
	)
}
