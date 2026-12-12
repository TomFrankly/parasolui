// Writes bench data in the v2 layout, and makes a bench version in it from a bench v1 folder:
//
//   node apps/bench/scripts/bench-v2.mjs <bench v1 folder> <new folder>   # needs ImageMagick 7 (`magick`)
//
// What v2 changes, so a first view fetches only what it shows:
// - Each relation is stored on one side (index.json `relations`, side `a`); the app works out side `b`
//   (backLinks in src/lib/relations.ts) once both collections have loaded.
// - Fields nothing shows (UNSHOWN) are left out.
// - Long text shown only on a row's page (`pageText`) goes into files of TEXT_ROWS rows each, which
//   the app fetches when a page opens.
// - A collection over PART_BYTES is split into parts of a fixed number of rows (`partRows`).
// - manifest.json lists the data files (path, size, SHA-256); media.json, listed in it, the media.
// - FEATURED rows go first in their collection, so they're in the first part a view loads.
// - Each picture with a thumbnail also gets a card-sized copy (CARD_WIDTH px wide), and its value
//   lists both in `srcset`, so a gallery card on a 2× or 3× screen picks the sharper one and a 1×
//   screen keeps the thumbnail. The copies are this version's own files (`cards/<folder>/<file>`,
//   listed in manifest.json), not media: a version that reuses an earlier one's media still has them.
// v1 is only read. Its media folder is linked, not copied.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { promisify } from 'node:util'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { backLinks } from '../src/lib/relations.ts'

/**
 * The version this script writes. bench v2 was the first in this layout; bench v3 adds FEATURED
 * (from a bench v1 build that includes those books) and the pictures' card copies. A published
 * version never changes: a change to the data or its order is a new version, in a new folder.
 */
export const VERSION = 'bench v3'
/** How wide a picture's card copy is: a gallery card is up to about 340 CSS px, and a phone screen 3×. */
export const CARD_WIDTH = 1000
/** WebP quality for the card copy: on a 2× or 3× screen its pixels are too small to show the loss. */
export const CARD_QUALITY = 60
/** A picture gets a card copy only when its own width is this many times its thumbnail's: less, and the copy adds little. */
const CARD_GAIN = 1.5
/** The most a collection's file holds before it's split into parts. */
export const PART_BYTES = 2 * 1024 * 1024
/** Rows per page-text file: a page fetches one small file, not the whole column. */
export const TEXT_ROWS = 50

/** The long text each collection shows only on a row's page. */
export const PAGE_TEXT = {
	artworks: ['description', 'provenanceText', 'exhibitionHistory', 'publicationHistory'],
	books: ['summary'],
	videos: ['description'],
}

/**
 * Rows put first in their collection, in this order, so a first view (the first rows of the first
 * part) shows them. Ids missing from a collection are skipped.
 */
export const FEATURED = {
	books: [
		'541', // Edith Wharton, The Age of Innocence
		'145', // George Eliot, Middlemarch
		'1023', // Charles Dickens, Bleak House
		'8800', // Dante Alighieri, The Divine Comedy
		'2833', // Henry James, The Portrait of a Lady, Volume 1
		'2641', // E. M. Forster, A Room with a View
		'284', // Edith Wharton, The House of Mirth
	],
}

/** `rows` with the `featured` ids first, in that order; the rest keep their order. */
export function featuredFirst(rows, featured = []) {
	const byId = new Map(rows.map((r) => [r.id, r]))
	const first = [...new Set(featured)].filter((id) => byId.has(id)).map((id) => byId.get(id))
	const set = new Set(first)
	return [...first, ...rows.filter((r) => !set.has(r))]
}

/** Fields no table, page or hover card shows: left out of v2 (v1 still has them). */
export const UNSHOWN = {
	artworks: ['shortDescription'],
	books: ['excerpt'],
}

const pad = (n) => String(n).padStart(3, '0')
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** Rows per part: a round number that keeps a part near `bytes`. */
export function rowsPerPart(rows, size, bytes = PART_BYTES) {
	const per = Math.max(1, Math.floor((rows * bytes) / size))
	const step = per >= 1000 ? 1000 : per >= 100 ? 100 : 1
	return Math.max(1, Math.floor(per / step) * step)
}

const toColumns = (rows, fields, offset) => {
	const columns = Object.fromEntries(fields.map((f) => [f, []]))
	for (const r of rows) for (const f of fields) columns[f].push(f === 'id' ? r.id : (r.values[f] ?? null))
	return { offset, count: rows.length, columns }
}

/**
 * Writes `collections` ({ key: { format: 'rows' | 'columns', rows, fields? } }) to `out` in the v2
 * layout. Changes the rows: drops each relation's `b` side and the `drop` fields, moves `pageText`
 * into its own files, and puts each collection's `featured` ids first.
 */
export function writeBench(out, { version = VERSION, built, kinds, relations, collections, pageText = {}, drop = {}, featured = {}, partRows = {}, textRows = TEXT_ROWS, index = {}, media, files: own = [], pretty = false }) {
	const written = []
	const write = (path, data) => {
		const bytes = Buffer.from(pretty ? JSON.stringify(data, null, '\t') + '\n' : JSON.stringify(data))
		mkdirSync(dirname(join(out, path)), { recursive: true })
		writeFileSync(join(out, path), bytes)
		written.push({ path, size: bytes.length, sha256: sha(bytes) })
		return bytes.length
	}
	const rowsOf = (key) => collections[key]?.rows
	for (const r of relations) for (const row of rowsOf(r.b) ?? []) delete row.values[r.bf]
	for (const [key, fields] of Object.entries(drop)) for (const row of rowsOf(key) ?? []) for (const f of fields) delete row.values[f]
	for (const [key, ids] of Object.entries(featured)) if (collections[key]) collections[key] = { ...collections[key], rows: featuredFirst(collections[key].rows, ids) }

	const files = {}
	const counts = {}
	for (const [key, c] of Object.entries(collections)) {
		const f = (files[key] = { format: c.format })
		counts[key] = c.rows.length
		const text = pageText[key]
		if (text?.length) {
			f.pageText = { fields: text, rows: textRows, parts: [] }
			for (let i = 0; i < c.rows.length; i += textRows) {
				const chunk = {}
				for (const row of c.rows.slice(i, i + textRows)) {
					const own = {}
					for (const field of text) {
						if (row.values[field] != null && row.values[field] !== '') own[field] = row.values[field]
						delete row.values[field]
					}
					if (Object.keys(own).length) chunk[row.id] = own
				}
				const path = `${key}/text/${pad(i / textRows)}.json`
				write(path, { offset: i, rows: chunk })
				f.pageText.parts.push(path)
			}
		}
		const fields = c.format === 'columns' ? (c.fields ?? ['id', ...new Set(c.rows.flatMap((r) => Object.keys(r.values)))]) : null
		if (fields) f.fields = fields
		const whole = c.format === 'columns' ? toColumns(c.rows, fields, 0) : { rows: c.rows }
		const size = Buffer.byteLength(JSON.stringify(whole))
		if (!partRows[key] && size <= PART_BYTES) {
			write(`${key}.json`, whole)
			f.path = `${key}.json`
			continue
		}
		const per = partRows[key] ?? rowsPerPart(c.rows.length, size)
		f.partRows = per
		f.parts = []
		for (let i = 0; i < c.rows.length; i += per) {
			const slice = c.rows.slice(i, i + per)
			const path = `${key}/part-${pad(i / per)}.json`
			write(path, c.format === 'columns' ? toColumns(slice, fields, i) : { offset: i, rows: slice })
			f.parts.push(path)
		}
	}
	write('index.json', { version, ...(built ? { built } : {}), counts, kinds, files, relations, ...index })
	const manifest = { version, ...(built ? { built } : {}), entries: [...written, ...own].sort((a, b) => (a.path < b.path ? -1 : 1)) }
	if (media) {
		const list = { version, entries: media }
		const bytes = Buffer.from(JSON.stringify(list))
		writeFileSync(join(out, 'media.json'), bytes)
		manifest.entries.push({ path: 'media.json', size: bytes.length, sha256: sha(bytes) })
		manifest.media = { path: 'media.json', files: media.length, bytes: media.reduce((n, e) => n + e.size, 0) }
	}
	writeFileSync(join(out, 'manifest.json'), pretty ? JSON.stringify(manifest, null, '\t') + '\n' : JSON.stringify(manifest))
	return { counts, files, written }
}

/** A v1 collection's rows, from one file or parts, by row or by column. */
function readV1(dir, f) {
	const rows = []
	for (const path of f.parts ?? [f.path]) {
		const data = JSON.parse(readFileSync(join(dir, path), 'utf8'))
		if (data.columns) {
			const names = Object.keys(data.columns).filter((k) => k !== 'id')
			for (let i = 0; i < data.count; i++) rows.push({ id: String(data.columns.id[i]), values: Object.fromEntries(names.map((k) => [k, data.columns[k][i]])) })
		} else rows.push(...data.rows)
	}
	return rows
}

/** Every relation's stored b side matches what its a side gives: nothing is lost by dropping it. */
export function checkBackLinks(collections, relations, kinds) {
	const loaded = new Map(Object.entries(collections).map(([k, c]) => [k, c.rows]))
	const derived = backLinks(loaded, relations, kinds)
	const wrong = []
	for (const r of relations) {
		const got = derived.get(r.b)
		if (!loaded.has(r.a) || !loaded.has(r.b)) continue
		for (const row of loaded.get(r.b)) {
			const stored = JSON.stringify(row.values[r.bf] ?? [])
			if (stored !== JSON.stringify(got?.get(row.id)?.[r.bf] ?? [])) wrong.push(`${r.b}:${row.id}.${r.bf}`)
		}
	}
	return wrong
}

/** The card copy's path: `./data/media/<folder>/thumb/<file>` makes `./data/cards/<folder>/<file>`. Null for a thumbnail elsewhere. */
export const cardPath = (thumb) => {
	const m = /^\.\/data\/media\/(.+)\/thumb\/([^/]+)$/.exec(thumb)
	return m ? `./data/cards/${m[1]}/${m[2]}` : null
}

/**
 * Which pictures get a card copy: each local picture value (`{ src, thumb, width, thumbWidth }`)
 * (never a clip) whose own width is well past its thumbnail's. Returns { value, from, to, width } for each, `from`
 * and `to` paths in the data folder (no leading `./data/`).
 */
export function cardJobs(collections, width = CARD_WIDTH) {
	const local = (s) => typeof s === 'string' && /^\.\/data\//.test(s)
	const jobs = []
	for (const c of Object.values(collections))
		for (const row of c.rows)
			for (const value of Object.values(row.values)) {
				if (!value || typeof value !== 'object' || !local(value.src) || !local(value.thumb) || !(value.width > 0)) continue
				if (value.type ? !value.type.startsWith('image/') : !/\.(webp|jpe?g|png|avif)$/i.test(value.src)) continue // a clip: its still is the thumbnail
				const thumbWidth = value.thumbWidth ?? Math.min(value.width, 400)
				const to = cardPath(value.thumb)
				if (!to || value.width < thumbWidth * CARD_GAIN) continue
				jobs.push({ value, from: value.src.slice(7), to: to.slice(7), thumbWidth, width: Math.min(width, value.width) })
			}
	return jobs
}

/** Adds each job's `srcset` (thumbnail, then card copy) to its picture value. */
export function addSrcsets(jobs) {
	for (const j of jobs) j.value.srcset = [{ src: j.value.thumb, width: j.thumbWidth }, { src: `./data/${j.to}`, width: j.width }]
}

const run = promisify(execFile)

/** Makes the card copies that aren't there yet (ImageMagick 7, `magick`), `jobs` at a time. */
export async function makeCards(list, out, { quality = CARD_QUALITY, jobs = 8, log = () => {} } = {}) {
	let next = 0
	let made = 0
	const work = async () => {
		while (next < list.length) {
			const j = list[next++]
			const to = join(out, j.to)
			if (existsSync(to) && statSync(to).size) continue
			mkdirSync(dirname(to), { recursive: true })
			await run('magick', [join(out, j.from), '-resize', `${j.width}x>`, '-strip', '-quality', String(quality), '-define', 'webp:method=6', `${to}.tmp.webp`])
			renameSync(`${to}.tmp.webp`, to)
			if (++made % 500 === 0) log(`${made} card copies made`)
		}
	}
	await Promise.all(Array.from({ length: jobs }, work))
	return made
}

async function main([from, to]) {
	if (!from || !to) throw new Error('usage: node apps/bench/scripts/bench-v2.mjs <bench v1 folder> <new folder>')
	const v1 = resolve(from)
	const out = resolve(to)
	if (out === v1 || out.startsWith(v1 + '/')) throw new Error('write v2 next to v1, not in it')
	const index = JSON.parse(readFileSync(join(v1, 'index.json'), 'utf8'))
	const manifest = JSON.parse(readFileSync(join(v1, 'manifest.json'), 'utf8'))
	// A folder holding only media and card copies is one whose copies were being made: carry on there.
	if (existsSync(out) && readdirSync(out).some((e) => e !== 'media' && e !== 'cards')) {
		const was = existsSync(join(out, 'index.json')) ? JSON.parse(readFileSync(join(out, 'index.json'), 'utf8')).version : null
		if (was !== VERSION) throw new Error(`${out} isn’t empty and isn’t ${VERSION}: not writing over it`)
		for (const e of readdirSync(out)) if (e !== 'media' && e !== 'cards') rmSync(join(out, e), { recursive: true, force: true })
	}
	mkdirSync(out, { recursive: true })
	const collections = {}
	for (const [key, f] of Object.entries(index.files)) collections[key] = { format: f.format, rows: readV1(v1, f), ...(f.fields ? { fields: f.fields } : {}) }
	const wrong = checkBackLinks(collections, index.relations, index.kinds)
	if (wrong.length) throw new Error(`${wrong.length} stored links aren’t what their other side gives, e.g. ${wrong.slice(0, 5).join(', ')}`)
	const cards = cardJobs(collections)
	if (!existsSync(join(out, 'media'))) symlinkSync(relative(out, join(v1, 'media')), join(out, 'media'))
	console.log(`making ${cards.length} card copies (${CARD_WIDTH} px, quality ${CARD_QUALITY}); those already there are kept`)
	await makeCards(cards, out, { log: console.log })
	addSrcsets(cards)
	const media = manifest.entries.filter((e) => e.path.startsWith('media/')).map(({ path, size, sha256 }) => ({ path, size, sha256 }))
	const cardFiles = cards.map((j) => {
		const bytes = readFileSync(join(out, j.to))
		return { path: j.to, size: bytes.length, sha256: sha(bytes) }
	})
	const { notes = {}, sources, links } = index
	writeBench(out, {
		built: new Date().toISOString(),
		kinds: index.kinds,
		relations: index.relations,
		collections,
		pageText: PAGE_TEXT,
		drop: UNSHOWN,
		featured: FEATURED,
		media,
		files: cardFiles,
		index: {
			from: { version: index.version, built: index.built },
			links,
			sources,
			notes: {
				...notes,
				links: 'Links are "<kind>:<id>" strings. Each relation in `relations` is stored on its `a` side only; its `b` side is worked out when both collections have loaded. Counts kept as plain numbers (places.earthquakeCount, roles.count) are stored.',
				featured: 'Some rows (a few well-known books) go first in their collection, so a first view shows them; the rest keep their order from bench v1.',
				pageText: `A collection's pageText holds long text a row's page shows: files of ${TEXT_ROWS} rows each in the collection's order ({ offset, rows: { id: { field: text } } }).`,
				parts: `A collection over ${PART_BYTES / 1024 / 1024} MiB is split into parts of partRows rows each (the last may hold fewer), by row ({ offset, rows }) or by column ({ offset, count, columns }).`,
				media: 'media.json lists the media files (path, size, SHA-256); manifest.json lists the data files and media.json.',
				srcset: `A picture with a card copy lists it in srcset ([{ src, width }], smallest first): its thumbnail, then a copy up to ${CARD_WIDTH} px wide for gallery cards on 2× and 3× screens, one of this version's own files (cards/…, in manifest.json).`,
			},
		},
	})
	console.log(`${VERSION} written to ${out}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
	main(process.argv.slice(2)).catch((e) => {
		console.error(e.message)
		process.exit(1)
	})
