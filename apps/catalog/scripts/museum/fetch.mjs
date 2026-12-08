#!/usr/bin/env node
/**
 * The catalog's museum data, step 1 of 3: its sources, fetched once into <MUSEUM_DATA>/raw.
 * MUSEUM_DATA defaults to apps/catalog/.data/museum (ignored by git). From the repo's root:
 *
 *   node apps/catalog/scripts/museum/fetch.mjs [--count 400]   The Met's objects and 15 books → raw/
 *   node apps/catalog/scripts/museum/build-media.mjs          each work's pictures → app/media/
 *   node apps/catalog/scripts/museum/build-data.mjs           the tables and each page → app/*.json
 *
 * The dev server then serves app/ at /__catalog/museum (scripts/museum.mjs; MUSEUM_DIR points it at
 * another built app/ folder). Every script only makes what isn't there yet. build-media.mjs needs
 * ImageMagick 7 (`magick`) with WebP. For 400 works the build makes 1,126 pictures (about 490 MB at
 * full size), 189 artists, 19 departments, 267 subjects, 15 books and a 10 MB bodies.json.
 *
 * Sources: The Met Open Access (object data and pictures of public-domain works, CC0; only
 * `isPublicDomain` works are kept), and Project Gutenberg (the books' text, public domain in the US,
 * its header and license cut off; each page credits the book with a link to its Gutenberg page).
 * The Met's API turns away a fast caller for a while (403): the fetch backs off and skips what it
 * can't get.
 *
 * What this step fetches:
 *
 * - objects/<id>.json: public-domain works with pictures from The Met's Open Access API (CC0),
 *   chosen across departments by a few highlight searches. `--count` (400) says how many.
 * - books/<id>.txt: art books from Project Gutenberg (public domain in the US), their Gutenberg
 *   header and license cut off, so each page's excerpt is the book's own text.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const DATA = process.env.MUSEUM_DATA || new URL('../../.data/museum', import.meta.url).pathname
const RAW = join(DATA, 'raw')
const arg = (name, fallback) => {
	const i = process.argv.indexOf(`--${name}`)
	return i > 0 ? process.argv[i + 1] : fallback
}
const COUNT = Number(arg('count', 400))
const API = 'https://collectionapi.metmuseum.org/public/collection'

/** The books the pages quote: each about art, so an excerpt reads as if it belongs on a museum page. */
export const BOOKS = [
	{ id: 2398, title: 'The Renaissance: Studies in Art and Poetry', author: 'Walter Pater' },
	{ id: 25326, title: 'Lives of the Most Eminent Painters, Sculptors and Architects, Vol. 1', author: 'Giorgio Vasari' },
	{ id: 2176, title: 'Seven Discourses on Art', author: 'Sir Joshua Reynolds' },
	{ id: 35898, title: 'The Seven Lamps of Architecture', author: 'John Ruskin' },
	{ id: 5000, title: 'The Notebooks of Leonardo da Vinci', author: 'Leonardo da Vinci' },
	{ id: 174, title: 'The Picture of Dorian Gray', author: 'Oscar Wilde' },
	{ id: 2181, title: 'The Marble Faun, Volume 1', author: 'Nathaniel Hawthorne' },
	{ id: 25759, title: 'Lives of the Most Eminent Painters, Sculptors and Architects, Vol. 2', author: 'Giorgio Vasari' },
	{ id: 26860, title: 'Lives of the Most Eminent Painters, Sculptors and Architects, Vol. 3', author: 'Giorgio Vasari' },
	{ id: 28420, title: 'Lives of the Most Eminent Painters, Sculptors and Architects, Vol. 4', author: 'Giorgio Vasari' },
	{ id: 28421, title: 'Lives of the Most Eminent Painters, Sculptors and Architects, Vol. 5', author: 'Giorgio Vasari' },
	{ id: 2074, title: 'The Civilisation of the Renaissance in Italy', author: 'Jacob Burckhardt' },
	{ id: 16917, title: 'Art', author: 'Clive Bell' },
	{ id: 29907, title: 'Modern Painters, Volume 1', author: 'John Ruskin' },
	{ id: 30755, title: 'The Stones of Venice, Volume 2', author: 'John Ruskin' },
]

/** Searches that between them cover paintings, prints, sculpture, armor, ceramics and textiles. */
const SEARCHES = ['painting', 'portrait', 'landscape', 'sculpture', 'armor', 'vase', 'print', 'textile', 'flowers', 'drawing', 'photograph', 'bronze', 'manuscript', 'jewelry']
/** At most this many from one department, so no one department fills the list. */
const PER_DEPARTMENT = Math.max(6, Math.ceil(COUNT / 7))

const wait = (ms) => new Promise((done) => setTimeout(done, ms))
async function json(url) {
	for (let attempt = 0; attempt < 4; attempt++) {
		const res = await fetch(url, { headers: { 'user-agent': 'parasol-museum-demo/0.1' } })
		if (res.ok) return res.json()
		if (res.status === 404) return null
		// The API turns a fast caller away for a while (403): back off.
		await wait(3000 * (attempt + 1))
	}
	console.warn(`\n${url}: failed after 4 tries, skipped`)
	return null
}

async function fetchObjects() {
	const dir = join(RAW, 'objects')
	mkdirSync(dir, { recursive: true })
	const have = readdirSync(dir).filter((f) => f.endsWith('.json'))
	if (have.length >= COUNT) return console.log(`objects: ${have.length} already here`)
	const byDept = new Map()
	for (const f of have) {
		const o = JSON.parse(readFileSync(join(dir, f), 'utf8'))
		byDept.set(o.department, (byDept.get(o.department) ?? 0) + 1)
	}
	let kept = have.length
	const seen = new Set(have.map((f) => Number(f.replace('.json', ''))))
	// Round-robin over the searches, one page at a time, so every search gets its turn.
	const offsets = new Map(SEARCHES.map((q) => [q, 0]))
	while (kept < COUNT && offsets.size) {
		for (const q of [...offsets.keys()]) {
			if (kept >= COUNT) break
			const offset = offsets.get(q)
			const page = await json(`${API}/v1.1/search?isHighlight=true&hasImages=true&q=${encodeURIComponent(q)}&offset=${offset}&limit=20`)
			const ids = page?.objectIDs ?? []
			if (!ids.length) {
				offsets.delete(q)
				continue
			}
			offsets.set(q, offset + ids.length)
			for (const id of ids) {
				if (kept >= COUNT || seen.has(id)) continue
				seen.add(id)
				const o = await json(`${API}/v1/objects/${id}`)
				await wait(150)
				if (!o?.isPublicDomain || !o.primaryImage || !o.title) continue
				if ((byDept.get(o.department) ?? 0) >= PER_DEPARTMENT) continue
				byDept.set(o.department, (byDept.get(o.department) ?? 0) + 1)
				writeFileSync(join(dir, `${id}.json`), JSON.stringify(o, null, '\t'))
				kept++
				process.stdout.write(`\robjects: ${kept}/${COUNT}  `)
			}
		}
	}
	console.log(`\nobjects: ${kept}, by department: ${[...byDept].map(([d, n]) => `${d} ${n}`).join(', ')}`)
}

/** A Gutenberg text without its header and license (between the START and END lines). */
export function bookText(raw) {
	const start = raw.search(/^\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG.*$/m)
	const end = raw.search(/^\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG.*$/m)
	const body = raw.slice(start < 0 ? 0 : raw.indexOf('\n', start) + 1, end < 0 ? raw.length : end)
	return body.replace(/\r\n/g, '\n').trim() + '\n'
}

async function fetchBooks() {
	const dir = join(RAW, 'books')
	mkdirSync(dir, { recursive: true })
	for (const b of BOOKS) {
		const file = join(dir, `${b.id}.txt`)
		if (existsSync(file)) continue
		const res = await fetch(`https://www.gutenberg.org/cache/epub/${b.id}/pg${b.id}.txt`)
		if (!res.ok) throw new Error(`book ${b.id}: ${res.status}`)
		writeFileSync(file, bookText(await res.text()))
		console.log(`book: ${b.title}`)
	}
}

if (import.meta.url === `file://${process.argv[1]}`) {
	await fetchBooks()
	await fetchObjects()
}
