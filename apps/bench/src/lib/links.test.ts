import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { COLLECTIONS, PAGES, byKey } from './schema'
import { fileProblems, linkBothWays, manifestProblem, parseRows, resolvePictures, sha256, under, type Manifest } from './links'
import type { MemoryRow } from '@parasolui/views'

/** The tiny dataset in apps/bench/fixture (vitest runs from the repo's root). */
const read = (f: string) => readFileSync(join(process.cwd(), 'apps/bench/fixture', f))
const manifest = JSON.parse(read('manifest.json').toString()) as Manifest
const load = () => new Map(Object.entries(manifest.collections).map(([k, c]) => [k, parseRows(c.file, read(c.file).toString())]))
const row = (all: Map<string, MemoryRow[]>, key: string, id: string) => all.get(key)!.find((r) => r.id === id)!

describe('the fixture', () => {
	it('matches its manifest', async () => {
		expect(manifestProblem(manifest)).toBeNull()
		for (const [key, c] of Object.entries(manifest.collections)) {
			const b = read(c.file)
			const bytes = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
			expect(await fileProblems(key, c, bytes, parseRows(c.file, b.toString()).length)).toEqual([])
		}
	})
	it('has a collection in the schema for every file', () => {
		const keys = new Set(COLLECTIONS.map((c) => c.key))
		for (const key of Object.keys(manifest.collections)) expect(keys.has(key), key).toBe(true)
	})
})

describe('manifest checks', () => {
	it('says what a manifest lacks', () => {
		expect(manifestProblem(null)).toMatch(/isn’t an object/)
		expect(manifestProblem({ collections: {} })).toMatch(/no version/)
		expect(manifestProblem({ version: 'v1', collections: { a: { file: 'a.json' } } })).toMatch(/a needs a file and a row count/)
	})
	it('finds a file of the wrong size, count or hash', async () => {
		const bytes = new TextEncoder().encode('{"rows":[]}').buffer as ArrayBuffer
		const good = await sha256(bytes)
		expect(await fileProblems('a', { file: 'a.json', rows: 0, bytes: bytes.byteLength, sha256: good }, bytes, 0)).toEqual([])
		const wrong = await fileProblems('a', { file: 'a.json', rows: 2, bytes: 5, sha256: '00' }, bytes, 0)
		expect(wrong).toHaveLength(3)
	})
	it('reads one row per line from .ndjson', () => {
		expect(parseRows('e.ndjson', '{"id":"1","values":{}}\n\n{"id":"2","values":{}}\n').map((r) => r.id)).toEqual(['1', '2'])
	})
})

describe('links both ways', () => {
	it('lists each artwork on its artist, century and place', () => {
		const all = load()
		linkBothWays(COLLECTIONS, all)
		expect(row(all, 'people', '1').values.artworks).toEqual(['artwork:1'])
		expect(row(all, 'centuries', '19').values.artworks).toEqual(['artwork:1', 'artwork:2'])
		expect(row(all, 'centuries', '19').values.books).toEqual(['book:11', 'book:1342', 'book:84'])
		expect(row(all, 'places', '1').values.artworks).toEqual(['artwork:1', 'artwork:2'])
		expect(row(all, 'roles', '2').values.people).toEqual(['person:4', 'person:5'])
		expect(row(all, 'people', '6').values.films).toEqual(['film:disorder'])
		expect(row(all, 'channels', 'c1').values.videos).toEqual(['youtube:jNQXAC9IVRw'])
		expect(row(all, 'youtube', 'jNQXAC9IVRw').values.playlists).toEqual(['playlist:p1'])
		expect(row(all, 'playlists', 'p1').values.items).toEqual(['item:p1-1'])
	})
	it('adds nothing twice when the data has both sides', () => {
		const all = load()
		row(all, 'people', '1').values.artworks = ['artwork:1']
		linkBothWays(COLLECTIONS, all)
		linkBothWays(COLLECTIONS, all)
		expect(row(all, 'people', '1').values.artworks).toEqual(['artwork:1'])
	})
	it('leaves a link to a collection that isn’t loaded', () => {
		const all = load()
		all.delete('people')
		linkBothWays(COLLECTIONS, all)
		expect(row(all, 'artworks', '1').values.artists).toEqual(['person:1'])
	})
})

describe('paths', () => {
	it('puts a path under the data’s address and leaves an address alone', () => {
		expect(under('./data', 'img/a.webp')).toBe('./data/img/a.webp')
		expect(under('https://r2.example/v1/', './img/a.webp')).toBe('https://r2.example/v1/img/a.webp')
		expect(under('./data', 'https://i.ytimg.com/x.jpg')).toBe('https://i.ytimg.com/x.jpg')
		expect(under('./data', { src: 'v.mp4', poster: 'p.jpg' })).toEqual({ src: './data/v.mp4', poster: './data/p.jpg' })
	})
	it('resolves a film’s file', () => {
		const films = COLLECTIONS.find((c) => c.key === 'films')!
		const rows: MemoryRow[] = [{ id: '1', values: { file: 'video/a.mp4', poster: 'img/a.webp' } }]
		resolvePictures(films, rows, './data')
		expect(rows[0].values).toEqual({ file: './data/video/a.mp4', poster: './data/img/a.webp' })
	})
})

describe('pages', () => {
	it('each show a collection, with a unique address', () => {
		for (const p of PAGES) expect(byKey.has(p.collection), p.slug).toBe(true)
		expect(new Set(PAGES.map((p) => p.slug)).size).toBe(PAGES.length)
	})
	it('show only the part of a shared collection their section is about', () => {
		const all = load()
		linkBothWays(COLLECTIONS, all)
		const people = all.get('people')!
		const names = (slug: string) => people.filter((r) => PAGES.find((p) => p.slug === slug)!.only!(r.values)).map((r) => r.values.name)
		expect(names('artists')).toEqual(['Georges Seurat', 'Vincent van Gogh', 'Edward Hopper'])
		expect(names('authors')).toEqual(['Jane Austen', 'Herman Melville'])
		expect(names('film-people')).toEqual(['Preston Black'])
	})
	it('name every field their views show', () => {
		for (const p of PAGES) {
			const fields = byKey.get(p.collection)!.fields
			const ids = new Set(fields.map((f) => f.id))
			for (const v of p.starters(fields)) {
				for (const s of v.sorts) expect(ids.has(s.field), `${p.slug}: ${v.name} sorts by ${s.field}`).toBe(true)
				for (const f of v.filters) if ('field' in f) expect(ids.has(f.field), `${p.slug}: ${v.name} filters ${f.field}`).toBe(true)
			}
		}
	})
})
