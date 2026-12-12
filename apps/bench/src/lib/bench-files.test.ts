// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { COLLECTIONS, PAGES, byKey } from './schema'
import { bookParagraphs, dataProblem, fileProblems, filesOf, pageTextFile, parseRows, playlistCovers, remoteThumb, resolvePictures, sha256, dataUrl, THUMB_WIDTH, type Index, type Manifest } from './bench-files'
import { backLinks } from './relations'
import { bodyOf } from './page'
import type { MemoryRow } from '@parasolui/views'
import { openIn, peekShows } from '@parasolui/views/core'
import { docJSON, readDoc, schema } from '@parasolui/editor/schema'

const read = (f: string) => readFileSync(fileURLToPath(new URL(`../../fixture/${f}`, import.meta.url)))
const manifest = JSON.parse(read('manifest.json').toString()) as Manifest
const index = JSON.parse(read('index.json').toString()) as Index
const load = () => new Map(Object.keys(index.files).map((k) => [k, filesOf(index, k).flatMap((f) => parseRows(f, read(f).toString()))]))
/** A row's page text, from the file its place in the collection puts it in. */
const textOf = (key: string, id: string) => {
	const at = load().get(key)!.findIndex((r) => r.id === id)
	const file = pageTextFile(index.files[key].pageText!, at)!
	return (JSON.parse(read(file).toString()) as { rows: Record<string, Record<string, unknown>> }).rows[id]
}
const row = (all: Map<string, MemoryRow[]>, key: string, id: string) => all.get(key)!.find((r) => r.id === id)!
const buf = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer

describe('the fixture', () => {
	it('matches its manifest and index', async () => {
		expect(dataProblem(manifest, index)).toBeNull()
		const entries = new Map(manifest.entries.map((e) => [e.path, e]))
		for (const key of Object.keys(index.files)) for (const f of [...filesOf(index, key), ...(index.files[key].pageText?.parts ?? [])]) expect(await fileProblems(f, entries.get(f), buf(read(f)))).toEqual([])
		for (const [key, rows] of load()) expect(rows.length, key).toBe(index.counts[key])
	})
	it('has a collection in the schema for every file, of the same kind', () => {
		for (const key of Object.keys(index.files)) expect(byKey.get(key)?.kind, key).toBe(index.kinds?.[key])
	})
	it('splits a big collection into parts of a fixed number of rows', () => {
		for (const [key, f] of Object.entries(index.files)) {
			if (!f.parts) continue
			const sizes = f.parts.map((p) => parseRows(p, read(p).toString()).length)
			expect(sizes.slice(0, -1).every((n) => n === f.partRows), key).toBe(true)
			expect(sizes.at(-1)! <= f.partRows!, key).toBe(true)
		}
	})
	it('reads earthquakes from columns, across parts', () => {
		const quakes = load().get('earthquakes')!
		expect(quakes.map((r) => r.id)).toEqual(['eq1', 'eq2', 'eq3', 'eq4', 'eq5'])
		expect(quakes[4].values).toMatchObject({ name: 'M 8.2 · Chile', magnitude: 8.2, region: 'Chile' })
		expect('id' in quakes[0].values).toBe(false)
	})
})

describe('links', () => {
	it('are stored on one side of each relation', () => {
		const all = load()
		for (const r of index.relations!) for (const row of all.get(r.b) ?? []) expect(r.bf in row.values, `${r.b}:${row.id}.${r.bf}`).toBe(false)
	})
	it('get their other side worked out once both collections have loaded', () => {
		const all = load()
		const quakes = all.get('earthquakes')!
		all.delete('earthquakes')
		const first = backLinks(all, index.relations!, index.kinds!)
		expect(first.get('people')!.get('Q34013')).toMatchObject({ artworks: ['artwork:27992'], channels: [] })
		expect(first.get('places')!.get('Q90')).toMatchObject({ artworks: ['artwork:27992', 'artwork:80607', 'artwork:28560'], peopleBorn: ['person:Q34013'], within: [] })
		expect(first.get('places')!.get('Q142')!.within).toEqual(['place:Q90'])
		expect(first.get('videos')!.get('jNQXAC9IVRw')).toMatchObject({ playlists: ['playlist:PL1'], playlistItems: ['playlist-item:PL1-0'] })
		// Earthquakes load later: until then a place's earthquakes are unknown, not none.
		expect('earthquakes' in first.get('places')!.get('Q800')!).toBe(false)
		all.set('earthquakes', quakes)
		const later = backLinks(all, index.relations!, index.kinds!, new Set(['earthquakes']))
		expect([...later.keys()]).toEqual(['places'])
		expect(later.get('places')!.get('Q800')).toEqual({ earthquakes: ['earthquake:eq1', 'earthquake:eq3'] })
		expect(later.get('places')!.get('Q90')).toEqual({ earthquakes: [] })
	})
})

describe('page text', () => {
	it('is kept out of the rows, in small files a page fetches', () => {
		const art = load().get('artworks')!.find((r) => r.id === '27992')!.values
		expect('description' in art).toBe(false)
		expect(textOf('artworks', '27992')).toEqual({ description: '<p>Seurat’s <em>best-known</em> work.</p>', exhibitionHistory: 'Paris, Eighth Impressionist Exhibition, 1886.\n\nNew York, <em>Seurat</em>, 1958.' })
		expect(textOf('books', '1342')).toMatchObject({ summary: 'A novel of manners.' })
		expect(textOf('books', '2701')).toBeUndefined()
	})
	it('makes a row’s page, with what is still loading said plainly', () => {
		const artworks = byKey.get('artworks')!
		const text = { ...textOf('artworks', '27992') }
		artworks.prepare!(text)
		const words = (doc: ReturnType<typeof bodyOf>) => (doc?.content ?? []).map((n) => n.content?.map((t) => t.text).join('') ?? '').filter(Boolean)
		expect(words(bodyOf(artworks, (f) => (f === 'name' ? 'La Grande Jatte' : undefined), { textPending: true }))).toEqual(['Loading this page’s text…'])
		expect(words(bodyOf(artworks, (f) => text[f]))).toEqual(['Seurat’s best-known work.', 'Exhibition history', 'Paris, Eighth Impressionist Exhibition, 1886.', 'New York, Seurat, 1958.'])
		const places = byKey.get('places')!
		const costaRica = (f: string) => (f === 'earthquakeCount' ? 1234 : undefined)
		expect(words(bodyOf(places, costaRica, { quakes: 'loading' }))).toEqual(['Loading this place’s 1,234 earthquakes…'])
		expect(words(bodyOf(places, costaRica, { quakes: 'not loaded' }))[0]).toMatch(/^This place has 1,234 earthquakes\. .*once they have loaded/)
		expect(bodyOf(places, costaRica)).toBeNull()
	})
	it('makes a description’s lines line breaks, in a paragraph per run between blank lines, as the editor reads them', () => {
		const description = 'Brand new: tab blocks.\n\n🧠 The template:\nhttps://example.com/t/\n\n🐦 Connect with me:\n--------\nTwitter ➔ https://example.com/x\n'
		const page = bodyOf(byKey.get('videos')!, (f) => (f === 'description' ? description : undefined))!
		const blocks = page.content!.filter((n) => n.content?.length)
		expect(blocks.map((b) => b.content!.map((n) => (n.type === 'hard_break' ? '\n' : n.text)).join(''))).toEqual(description.split('\n\n'))
		expect(JSON.stringify(page)).not.toMatch(/\\n/)
		// The editor reads it as it is: nothing for it to fix, so a save changes only what was typed.
		const strip = (j: unknown): unknown => JSON.parse(JSON.stringify(j, (k, v) => (k === 'attrs' && v && typeof v === 'object' && 'id' in v ? undefined : v)))
		expect(strip(docJSON(readDoc(schema, page).doc))).toEqual(strip(page))
	})
})

describe('data checks', () => {
	it('says what manifest.json or index.json lacks', () => {
		expect(dataProblem(null, index)).toMatch(/isn’t an object/)
		expect(dataProblem({ entries: [] }, index)).toMatch(/no version/)
		expect(dataProblem({ version: 'v1' }, index)).toMatch(/lists no files/)
		expect(dataProblem(manifest, {})).toMatch(/lists no collections/)
		expect(dataProblem(manifest, { counts: {}, files: { a: { format: 'rows' } } })).toMatch(/a has no files/)
		expect(dataProblem(manifest, { counts: {}, files: { a: { format: 'rows', path: 'a.json' } } })).toMatch(/a has no row count/)
	})
	it('finds a file that is missing from the manifest, or of the wrong size or hash', async () => {
		const bytes = new TextEncoder().encode('{"rows":[]}').buffer as ArrayBuffer
		const good = await sha256(bytes)
		expect(await fileProblems('a.json', { path: 'a.json', size: bytes.byteLength, sha256: good }, bytes)).toEqual([])
		expect(await fileProblems('a.json', undefined, bytes)).toEqual(['a.json isn’t in the manifest'])
		expect(await fileProblems('a.json', { path: 'a.json', size: 5 }, bytes)).toHaveLength(1)
		expect(await fileProblems('a.json', { path: 'a.json', size: bytes.byteLength, sha256: '00' }, bytes)).toEqual(['a.json: its SHA-256 isn’t the manifest’s'])
	})
	it('reads a file of one row per line', () => {
		expect(parseRows('a.ndjson', '{"id":"1","values":{}}\n\n{"id":"2","values":{}}\n').map((r) => r.id)).toEqual(['1', '2'])
	})
})

describe('paths', () => {
	it('makes the data’s ./data/ paths into addresses under where it is served', () => {
		expect(dataUrl('/data', './data/media/a.webp')).toBe('/data/media/a.webp')
		expect(dataUrl('https://cdn.example/bench/', 'media/a.webp')).toBe('https://cdn.example/bench/media/a.webp')
		expect(dataUrl('/data', 'https://x.test/a.jpg')).toBe('https://x.test/a.jpg')
		// Media from an earlier version's folder; the version's own files still from its own.
		expect(dataUrl('https://d.test/v3', './data/media/a.webp', 'https://d.test/v2')).toBe('https://d.test/v2/media/a.webp')
		expect(dataUrl('https://d.test/v3', './data/pages/1.json', 'https://d.test/v2')).toBe('https://d.test/v3/pages/1.json')
		expect(dataUrl('/data', { src: './data/a.webp', thumb: './data/t.webp', width: 1 })).toEqual({ src: '/data/a.webp', thumb: '/data/t.webp', width: 1 })
		// A version reusing an earlier one's media: media/ from there, its own card copies from itself.
		expect(dataUrl('https://d.test/v3', { src: './data/media/l.webp', srcset: [{ src: './data/media/t.webp', width: 400 }, { src: './data/cards/c.webp', width: 1000 }] }, 'https://d.test/v2')).toEqual({ src: 'https://d.test/v2/media/l.webp', srcset: [{ src: 'https://d.test/v2/media/t.webp', width: 400 }, { src: 'https://d.test/v3/cards/c.webp', width: 1000 }] })
		expect(dataUrl('https://d.test/v3/', { src: './data/a.webp', srcset: [{ src: './data/t.webp', width: 400 }, { src: './data/c.webp', width: 1000 }] })).toEqual({ src: 'https://d.test/v3/a.webp', srcset: [{ src: 'https://d.test/v3/t.webp', width: 400 }, { src: 'https://d.test/v3/c.webp', width: 1000 }] })
	})
	it('gives a remote picture a thumbnail its server makes at the data’s thumbnail width', () => {
		const portrait = 'http://commons.wikimedia.org/wiki/Special:FilePath/Van%20Gogh.jpg'
		expect(dataUrl('/data', portrait)).toEqual({ src: portrait, thumb: `https://commons.wikimedia.org/wiki/Special:FilePath/Van%20Gogh.jpg?width=${THUMB_WIDTH}` })
		expect(remoteThumb('https://yt3.ggpht.com/ytc/abc=s800-c-k-c0x00ffffff-no-rj')).toBe(`https://yt3.ggpht.com/ytc/abc=s${THUMB_WIDTH}-c-k-c0x00ffffff-no-rj`)
		expect(dataUrl('/data', { src: 'https://yt3.ggpht.com/a=s88', thumb: 'https://x.test/t.jpg' })).toEqual({ src: 'https://yt3.ggpht.com/a=s88', thumb: 'https://x.test/t.jpg' })
		expect(remoteThumb('https://yt3.ggpht.com/a=s88')).toBeNull()
		expect(remoteThumb('https://commons.wikimedia.org/wiki/Special:FilePath/A.jpg#top')).toBe(`https://commons.wikimedia.org/wiki/Special:FilePath/A.jpg?width=${THUMB_WIDTH}#top`)
		expect(dataUrl('/data', 'https://x.test/a.jpg')).toBe('https://x.test/a.jpg')
	})
	it('resolves a film’s file and its thumbnail', () => {
		const videos = byKey.get('videos')!
		const rows = load().get('videos')!
		resolvePictures(videos, rows, '/data')
		expect(row(new Map([['videos', rows]]), 'videos', 'disorder_in_the_court').values).toMatchObject({
			video: { src: '/data/media/videos/file/disorder_in_the_court.mp4', poster: '/data/media/videos/large/disorder_in_the_court.webp' },
			thumbnail: { src: '/data/media/videos/large/disorder_in_the_court.webp' },
		})
	})
})

describe('playlists', () => {
	it('get their first video’s thumbnail', () => {
		const all = load()
		playlistCovers(all.get('playlists')!, all.get('videos')!)
		expect(row(all, 'playlists', 'PL1').values.cover).toMatchObject({ src: './data/media/videos/large/jNQXAC9IVRw.webp' })
	})
})

describe('collections', () => {
	it('work out values as they load', () => {
		const all = load()
		const art = { ...textOf('artworks', '27992') }
		byKey.get('artworks')!.prepare!(art)
		expect(art.description).toBe('Seurat’s best-known work.')
		const film = row(all, 'videos', 'disorder_in_the_court').values
		byKey.get('videos')!.prepare!(film)
		expect(film.minutes).toBe(16.6)
	})
	it('link only to kinds the schema has', () => {
		const kinds = new Set(COLLECTIONS.map((c) => c.kind))
		for (const c of COLLECTIONS) for (const f of c.fields) if (f.type === 'ref') expect(kinds.has(f.refKinds![0]), `${c.key}.${f.id}`).toBe(true)
	})
})

describe('pages', () => {
	it('each show a collection, with a unique address', () => {
		for (const p of PAGES) expect(byKey.has(p.collection), p.slug).toBe(true)
		expect(new Set(PAGES.map((p) => p.slug)).size).toBe(PAGES.length)
	})
	it('name only their collection’s fields in their views', () => {
		for (const p of PAGES) {
			const fields = byKey.get(p.collection)!.fields
			const ids = new Set(fields.map((f) => f.id))
			for (const v of p.starters(fields)) {
				for (const s of v.sorts) expect(ids.has(s.field), `${p.slug}: ${v.name} sorts by ${s.field}`).toBe(true)
				for (const f of v.filters) if ('field' in f) expect(ids.has(f.field), `${p.slug}: ${v.name} filters ${f.field}`).toBe(true)
				if (v.group) expect(ids.has(v.group.field), `${p.slug}: ${v.name} groups by ${v.group.field}`).toBe(true)
				if (v.calendar) expect(ids.has(v.calendar.field), `${p.slug}: ${v.name} dates by ${v.calendar.field}`).toBe(true)
				if (v.gallery?.cover) expect(ids.has(v.gallery.cover), `${p.slug}: ${v.name} covers with ${v.gallery.cover}`).toBe(true)
			}
		}
	})
})

describe('how starter views open rows', () => {
	const views = PAGES.flatMap((p) => p.starters(byKey.get(p.collection)!.fields).map((v) => ({ page: p.slug, v })))
	it('open a board or gallery row in a center peek', () => {
		const cards = views.filter(({ v }) => v.kind === 'board' || v.kind === 'gallery')
		expect(cards.some(({ v }) => v.kind === 'board') && cards.some(({ v }) => v.kind === 'gallery')).toBe(true)
		for (const { page, v } of cards) expect(openIn(v), `${page}: ${v.name}`).toBe('center')
	})
	it('keep a table as a table beside a side peek', () => {
		const tables = views.filter(({ v }) => v.kind === 'table')
		expect(tables.length).toBeGreaterThan(0)
		for (const { page, v } of tables) expect(peekShows(v), `${page}: ${v.name}`).toBe('table')
	})
	it('leave other layouts at the kit’s defaults', () => {
		for (const { page, v } of views.filter(({ v }) => v.kind === 'list')) expect(openIn(v), `${page}: ${v.name}`).toBe('side')
	})
})

describe('book text', () => {
	it('keeps the book between Gutenberg’s START and END lines, as paragraphs', () => {
		const text = 'Header\r\n*** START OF THE PROJECT GUTENBERG EBOOK X ***\r\n\r\nCHAPTER 1\r\n\r\nIt is a truth\r\nuniversally acknowledged.\r\n\r\n\r\nThe end.\r\n*** END OF THE PROJECT GUTENBERG EBOOK X ***\r\nLicense'
		expect(bookParagraphs(text)).toEqual(['CHAPTER 1', 'It is a truth universally acknowledged.', 'The end.'])
		expect(bookParagraphs('One\n\nTwo\nlines')).toEqual(['One', 'Two lines'])
	})
})
