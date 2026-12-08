#!/usr/bin/env node
/**
 * The museum data, step 3 of 3 (fetch.mjs says how to run all three): from what fetch.mjs and
 * build-media.mjs left in MUSEUM_DATA, into <MUSEUM_DATA>/app/, the folder the dev server serves:
 *
 * - artworks.json, artists.json, departments.json, tags.json, books.json: `{ rows }`, each row
 *   `{ id, values }`. A relation's value is `<kind>:<id>` (artwork, artist, department, tag, book), and
 *   each side of a relation lists the other.
 * - bodies.json: each work's page as the editor's JSON. It opens with what the work is (with mentions
 *   of its artist and department), shows its other views as figures, then quotes 2,500 to 4,000
 *   words of one of the books, ending with where the text and pictures come from.
 * - index.json: each table's row count.
 *
 *   node apps/catalog/scripts/museum/build-data.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BOOKS, DATA } from './fetch.mjs'

const RAW = join(DATA, 'raw')
const APP = join(DATA, 'app')
const MEDIA = JSON.parse(readFileSync(join(APP, 'media.json'), 'utf8'))
const LINK = (id) => `https://www.gutenberg.org/ebooks/${id}`

const slug = (s) =>
	s
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
const words = (s) => (s.match(/\S+/g) ?? []).length
/** A small, steady number from an id, so a work gets the same book and passage every build. */
const hash = (n) => (Math.imul(Number(n) ^ 0x9e3779b9, 2654435761) >>> 0) / 2 ** 32

// ── Books: paragraphs, with chapter headings found by their look ──────────────────────────────────

/** A line that reads as a heading: short, no full stop at the end, a chapter word or mostly capitals. */
function isHeading(p) {
	if (p.length > 90 || p.includes('\n')) return false
	if (/^(CHAPTER|BOOK|PART|SECTION|DISCOURSE|LECTURE|THE LAMP OF)\b/i.test(p)) return true
	if (/^[IVXLC]+\.?\s*$/.test(p)) return false
	const letters = p.replace(/[^A-Za-z]/g, '')
	return letters.length >= 4 && letters === letters.toUpperCase() && !/[.,;:]$/.test(p)
}
/** A paragraph on one line, without the editors' notes in square brackets (`[Footnote: …]`). */
const clean = (p) =>
	p
		.replace(/\[(Footnote|Sidenote|Note)[^\]]*\]/gi, '')
		.replace(/\s*\n\s*/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
const title = (p) => p.toLowerCase().replace(/(^|[\s(“"'-])([a-z])/g, (_, a, b) => a + b.toUpperCase())

function readBook(b) {
	const raw = readFileSync(join(RAW, 'books', `${b.id}.txt`), 'utf8')
	const paras = []
	for (const block of raw.split(/\n\s*\n/)) {
		const p = clean(block)
		// Leave out pictures' placeholders, rules of stars and a section's bare number (Leonardo's `254.`).
		if (!p || /^\[(Illustration|Footnote|Sidenote)/i.test(p) || /^[*\s.]+$/.test(p) || /^\d+\.?$/.test(p)) continue
		paras.push(isHeading(p) ? { heading: title(p) } : { text: p, words: words(p) })
	}
	// The front matter (title page, contents, a list of plates) is short lines: start after it.
	let from = Math.floor(paras.length * 0.04)
	while (from < paras.length && !(paras[from].words > 60)) from++
	return { ...b, paras: paras.slice(from) }
}
const books = BOOKS.map(readBook)

// ── Editor JSON ──────────────────────────────────────────────────────────────────────────────────

const t = (text, marks) => (marks?.length ? { type: 'text', text, marks } : { type: 'text', text })
const para = (content) => ({ type: 'paragraph', content })
const heading = (level, text) => ({ type: 'heading', attrs: { level }, content: [t(text)] })
const mention = (id, label) => ({ type: 'mention', attrs: { id, label } })
const link = (text, href) => t(text, [{ type: 'link', attrs: { href } }])

/** Gutenberg's `_italic_` as the editor's italic mark. */
function marked(text) {
	const out = []
	let at = 0
	for (const m of text.matchAll(/_([^_]+)_/g)) {
		if (m.index > at) out.push(t(text.slice(at, m.index)))
		out.push(t(m[1], [{ type: 'em' }]))
		at = m.index + m[0].length
	}
	if (at < text.length) out.push(t(text.slice(at)))
	return out.filter((n) => n.text)
}

/** A passage of `book`, from about `at` (0..1) through the book, to `want` words, from a chapter's start when one is near. */
function passage(book, at, want) {
	const { paras } = book
	let i = Math.floor(at * paras.length * 0.85)
	for (let k = i; k < Math.min(paras.length, i + 60); k++)
		if (paras[k].heading) {
			i = k
			break
		}
	const blocks = []
	let n = 0
	for (; i < paras.length && n < want; i++) {
		const p = paras[i]
		if (p.heading) blocks.push(heading(3, p.heading))
		else {
			// A short paragraph of verse or a quotation stands out as a quote.
			blocks.push(p.words < 40 && /^["“]/.test(p.text) ? { type: 'blockquote', content: [para(marked(p.text))] } : para(marked(p.text)))
			n += p.words
		}
	}
	return { blocks, words: n }
}

/** A figure: a picture with a caption. */
const figure = (pic, caption) => ({ type: 'image', attrs: { src: `./data/${pic.src}`, alt: caption, caption } })

// ── Tables ───────────────────────────────────────────────────────────────────────────────────────

const objects = readdirSync(join(RAW, 'objects'))
	.filter((f) => f.endsWith('.json'))
	.map((f) => JSON.parse(readFileSync(join(RAW, 'objects', f), 'utf8')))
	.filter((o) => MEDIA[o.objectID])
	.sort((a, b) => a.objectID - b.objectID)

const artists = new Map()
const departments = new Map()
const tags = new Map()
const bookRows = new Map(books.map((b) => [String(b.id), { id: String(b.id), values: { name: b.title, author: b.author, link: LINK(b.id), works: [], words: 0 } }]))
const artworks = []
const bodies = {}

/** A row of `table` by id, made the first time with `values`. */
function rowIn(table, id, values) {
	let r = table.get(id)
	if (!r) table.set(id, (r = { id, values: { ...values, works: [] } }))
	return r
}

for (const o of objects) {
	const id = String(o.objectID)
	const pics = MEDIA[o.objectID]
	const main = pics[0]
	const work = `artwork:${id}`
	const maker = o.constituents?.find((c) => c.role === 'Artist') ?? o.constituents?.[0]
	let artist = null
	if (maker && maker.name && !/^unknown/i.test(maker.name)) {
		const a = rowIn(artists, String(maker.constituentID), {
			name: maker.name,
			bio: o.artistDisplayBio || null,
			nationality: o.artistNationality || null,
			born: o.artistBeginDate || null,
			died: o.artistEndDate || null,
			wikidata: maker.constituentWikidata_URL || null,
		})
		a.values.works.push(work)
		artist = { id: `artist:${a.id}`, name: a.values.name }
	}
	const dept = rowIn(departments, slug(o.department), { name: o.department })
	dept.values.works.push(work)
	const tagIds = (o.tags ?? []).map((g) => {
		const r = rowIn(tags, slug(g.term), { name: g.term })
		r.values.works.push(work)
		return `tag:${r.id}`
	})
	const book = books[Math.floor(hash(id) * books.length)]
	const want = 2500 + Math.floor(hash(id + 7) * 1500)
	const { blocks, words: quoted } = passage(book, hash(id + 13), want)
	const br = bookRows.get(String(book.id))
	br.values.works.push(work)
	br.values.words += quoted

	const kind = (o.objectName || o.classification || 'work').toLowerCase()
	const intro = [
		para([t(`${o.title} is ${/^[aeiou]/.test(kind) ? 'an' : 'a'} ${kind}`), ...(artist ? [t(' by '), mention(artist.id, artist.name)] : o.culture ? [t(` from ${o.culture}`)] : []), ...(o.objectDate ? [t(`, made ${o.objectDate}`)] : []), t('. It is in the collection of '), mention(`department:${dept.id}`, dept.values.name), t(' at The Met.')]),
		...(o.medium || o.dimensions ? [para([t([o.medium, o.dimensions].filter(Boolean).join('. ') + '.')])] : []),
		...(tagIds.length ? [para([t('Subjects: '), ...tagIds.flatMap((tid, k) => [...(k ? [t(', ')] : []), mention(tid, tags.get(tid.slice(4)).values.name)]), t('.')])] : []),
	]
	// Its other views as figures, spread through the passage.
	const more = pics.slice(1)
	const body = [...intro, heading(2, `From ${book.title}`), para([t('By '), t(book.author, [{ type: 'em' }]), t('.')])]
	const gap = Math.max(4, Math.floor(blocks.length / (more.length + 1)))
	blocks.forEach((b, k) => {
		body.push(b)
		const m = k > 0 && k % gap === 0 ? more[k / gap - 1] : null
		if (m) body.push(figure(m, `${o.title}, view ${m.n + 1}`))
	})
	body.push(para([t('Text: '), link(book.title, LINK(book.id)), t(` by ${book.author}, in the public domain. Pictures: `), link('The Met', o.objectURL), t(', Open Access (CC0).')]))
	bodies[id] = { type: 'doc', content: body }

	artworks.push({
		id,
		values: {
			name: o.title,
			image: { src: `./data/${main.src}`, thumb: `./data/${main.thumb}`, width: main.width, height: main.height, title: o.title, page: o.objectURL, source: 'The Met', credit: { name: 'The Metropolitan Museum of Art', license: 'CC0' } },
			artist: artist?.id ?? null,
			department: `department:${dept.id}`,
			tags: tagIds,
			date: o.objectDate || null,
			year: Number.isFinite(o.objectBeginDate) ? o.objectBeginDate : null,
			medium: o.medium || null,
			classification: o.classification || o.objectName || null,
			culture: o.culture || o.artistNationality || null,
			dimensions: o.dimensions || null,
			creditLine: o.creditLine || null,
			accession: o.accessionNumber || null,
			link: o.objectURL,
			highlight: !!o.isHighlight,
			pictures: pics.length,
			book: `book:${book.id}`,
			words: quoted,
		},
	})
}

const counted = (table) => [...table.values()].map((r) => ({ ...r, values: { ...r.values, count: r.values.works.length } })).sort((a, b) => a.values.name.localeCompare(b.values.name))
const tables = {
	artworks,
	artists: counted(artists),
	departments: counted(departments),
	tags: counted(tags),
	books: counted(new Map([...bookRows].filter(([, r]) => r.values.works.length))),
}
for (const [name, rows] of Object.entries(tables)) writeFileSync(join(APP, `${name}.json`), JSON.stringify({ rows }))
writeFileSync(join(APP, 'bodies.json'), JSON.stringify(bodies))
writeFileSync(join(APP, 'index.json'), JSON.stringify({ counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])) }))
const total = artworks.reduce((n, r) => n + r.values.words, 0)
console.log(Object.entries(tables).map(([k, v]) => `${k} ${v.length}`).join(', '), `· ${Math.round(total / artworks.length)} words a page on average`)
