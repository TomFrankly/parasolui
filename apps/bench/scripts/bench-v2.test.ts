// @vitest-environment node
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { checkBackLinks, featuredFirst, rowsPerPart, writeBench } from './bench-v2.mjs'

const row = (id: string, values: Record<string, unknown>) => ({ id, values })
const relations = [{ a: 'books', af: 'authors', b: 'people', bf: 'books' }]
const kinds = { books: 'book', people: 'person' }

test('a stored back-link that its other side doesn’t give is caught before it’s dropped', () => {
	const people = [row('1', { name: 'Austen', books: ['book:a'] }), row('2', { name: 'Melville', books: [] })]
	expect(checkBackLinks({ books: { rows: [row('a', { authors: ['person:1'] })] }, people: { rows: people } }, relations, kinds)).toEqual([])
	expect(checkBackLinks({ books: { rows: [row('a', { authors: ['person:2'] })] }, people: { rows: people } }, relations, kinds)).toEqual(['people:1.books', 'people:2.books'])
})

test('writes one side of each relation, no unshown fields, page text in its own files, and parts of a fixed number of rows', () => {
	const out = mkdtempSync(join(tmpdir(), 'bench-v2-'))
	const books = Array.from({ length: 5 }, (_, i) => row(String(i), { name: `Book ${i}`, authors: ['person:1'], summary: i % 2 ? `Summary ${i}` : null, excerpt: 'Unshown' }))
	writeBench(out, { version: 'test', kinds, relations, collections: { books: { format: 'rows', rows: books }, people: { format: 'rows', rows: [row('1', { name: 'Austen', books: ['book:0'] })] } }, pageText: { books: ['summary'] }, drop: { books: ['excerpt'] }, partRows: { books: 2 }, textRows: 3, media: [{ path: 'media/a.webp', size: 4, sha256: 'x' }] })
	const json = (f: string) => JSON.parse(readFileSync(join(out, f), 'utf8'))
	const index = json('index.json')
	expect(index.files.books).toMatchObject({ partRows: 2, parts: ['books/part-000.json', 'books/part-001.json', 'books/part-002.json'], pageText: { fields: ['summary'], rows: 3, parts: ['books/text/000.json', 'books/text/001.json'] } })
	expect(json('people.json').rows[0].values).toEqual({ name: 'Austen' })
	expect(json('books/part-002.json')).toEqual({ offset: 4, rows: [row('4', { name: 'Book 4', authors: ['person:1'] })] })
	expect(json('books/text/000.json')).toEqual({ offset: 0, rows: { 1: { summary: 'Summary 1' } } })
	const manifest = json('manifest.json')
	expect(manifest.media).toEqual({ path: 'media.json', files: 1, bytes: 4 })
	expect(manifest.entries.map((e: { path: string }) => e.path)).toContain('books/text/001.json')
	expect(manifest.entries.every((e: { sha256: string }) => /^[0-9a-f]{64}$/.test(e.sha256))).toBe(true)
})

test('a part holds a round number of rows near the size asked for', () => {
	expect(rowsPerPart(501818, 101_000_000, 2 * 1024 * 1024)).toBe(10000)
	expect(rowsPerPart(5000, 18_000_000, 2 * 1024 * 1024)).toBe(500)
	expect(rowsPerPart(3, 10, 2)).toBe(1)
})

test('featured rows go first in their collection, so they land in the first part', () => {
	const ids = (rows: { id: string }[]) => rows.map((r) => r.id)
	const rows = ['a', 'b', 'c', 'd', 'e'].map((id) => row(id, {}))
	expect(ids(featuredFirst(rows, ['d', 'missing', 'b', 'd']))).toEqual(['d', 'b', 'a', 'c', 'e'])
	expect(ids(featuredFirst(rows))).toEqual(['a', 'b', 'c', 'd', 'e'])

	const out = mkdtempSync(join(tmpdir(), 'bench-v2-'))
	const books = Array.from({ length: 6 }, (_, i) => row(String(i), { name: `Book ${i}`, summary: `Summary ${i}` }))
	writeBench(out, { version: 'test', kinds, relations: [], collections: { books: { format: 'rows', rows: books } }, pageText: { books: ['summary'] }, featured: { books: ['5', '3'] }, partRows: { books: 2 }, textRows: 2 })
	const json = (f: string) => JSON.parse(readFileSync(join(out, f), 'utf8'))
	expect(ids(json('books/part-000.json').rows)).toEqual(['5', '3'])
	expect(ids(json('books/part-001.json').rows)).toEqual(['0', '1'])
	expect(json('books/text/000.json').rows).toEqual({ 5: { summary: 'Summary 5' }, 3: { summary: 'Summary 3' } })
})
