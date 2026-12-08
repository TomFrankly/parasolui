// The Pages section's sample content (wiki/): the tree and every kind of page, checked against the
// page editor's schema. A few books and works, as the data files have them, cover the shapes; the
// real data runs too when it's on this computer (MUSEUM_DIR, or the catalog's .data/museum/app).
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { schema } from '@parasolui/editor/schema'
import { readPage } from '@parasolui/editor'
import { booksFrom, ids, worksFrom, type Library } from './data'
import { bodyFrom, docFor, type WikiData } from './generate'
import { Tree } from '@parasolui/tree'
import { buildTree, type PageNode } from './tree'
import type { Json } from './pm'

const VOL = 'Lives of the Most Eminent Painters, Sculptors and Architects, Vol.'
const book = (id: number, name: string, author: string, works: number[]) => ({ id: String(id), values: { name, author, link: `https://www.gutenberg.org/ebooks/${id}`, works: works.map((w) => `artwork:${w}`), words: works.length * 3000, count: works.length } })
const work = (id: number, name: string, tags: string[], extra: Record<string, unknown> = {}) => ({
	id: String(id),
	values: { name, image: { src: `./data/media/${id}-0.webp`, thumb: `./data/media/${id}-0-thumb.webp` }, artist: `artist:${id + 1000}`, department: 'department:european-paintings', tags: tags.map((t) => `tag:${t}`), date: '1500', medium: 'Oil on wood', words: 2500 + id, ...extra },
})
const BOOKS = { rows: [
	book(16917, 'Art', 'Clive Bell', [1, 2]),
	book(25326, `${VOL} 1`, 'Giorgio Vasari', [3]),
	book(25759, `${VOL} 2`, 'Giorgio Vasari', [4]),
	book(26860, `${VOL} 3`, 'Giorgio Vasari', [5]),
	book(174, 'The Picture of Dorian Gray', 'Oscar Wilde', [6]),
] }
const WORKS = { rows: [
	work(1, 'The Harvesters', ['landscapes', 'men']),
	work(2, 'Wheat Fields', ['landscapes']),
	work(3, 'Madonna and Child', ['women', 'christ']),
	work(4, 'Saint John', ['men']),
	work(5, 'The Annunciation', ['women']),
	work(6, 'Portrait of a Man', ['landscapes', 'portraits'], { artist: null }),
] }
const LIB: Library = { books: booksFrom(BOOKS), works: worksFrom(WORKS) }

/** A work's page as bodies.json has it: what the work is (mentions of its artist and department), then a passage of its book. */
const body = (id: number): Json => ({
	type: 'doc',
	content: [
		{ type: 'paragraph', content: [{ type: 'text', text: 'A painting by ' }, { type: 'mention', attrs: { id: `artist:${id + 1000}`, label: 'A Painter' } }, { type: 'text', text: ', in ' }, { type: 'mention', attrs: { id: 'department:european-paintings', label: 'European Paintings' } }, { type: 'text', text: '.' }] },
		{ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'From Art' }] },
		{ type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: 'Art And History' }] },
		{ type: 'paragraph', content: [{ type: 'text', text: 'There is a connection between ' }, { type: 'text', text: 'art', marks: [{ type: 'em' }] }, { type: 'text', text: ' and religion.' }] },
		{ type: 'image', attrs: { src: `/__catalog/museum/media/${id}-1.webp`, alt: 'Another view', caption: 'Another view' } },
		{ type: 'blockquote', content: [{ type: 'paragraph', content: [{ type: 'text', text: '“A short line of verse.”' }] }] },
		{ type: 'paragraph', content: [{ type: 'text', text: 'Text: ' }, { type: 'text', text: 'Art', marks: [{ type: 'link', attrs: { href: 'https://www.gutenberg.org/ebooks/16917' } }] }] },
	],
})
const BODIES = Object.fromEntries(WORKS.rows.map((w) => [w.id, body(Number(w.id))]))
const ALL: WikiData = { ...LIB, bodies: (n) => bodyFrom(BODIES, n) }

/**
 * Throws if the JSON isn't a valid document of the editor's schema. The Block sampler alone holds
 * one block the schema lacks (a footnote from another app): it must read with that one block kept, not lost.
 */
const check = (json: Json, id?: string) => {
	if (id !== ids.sampler) return schema.nodeFromJSON(json).check()
	const read = readPage(json)
	if (read.readOnly || read.kept !== 1) throw new Error(`the Block sampler kept ${read.kept} blocks${read.readOnly ? ' and lost some' : ''}`)
}
const types = (json: Json, into = new Set<string>()): Set<string> => {
	into.add(json.type === 'heading' ? `heading${json.attrs?.level}` : json.type === 'flat_list_item' ? `list:${json.attrs?.kind}` : json.type)
	for (const m of json.marks ?? []) into.add(`mark:${m.type}`)
	for (const k of json.content ?? []) types(k, into)
	return into
}

describe('the data', () => {
	it('reads books and works from their files, pictures under the dev server’s address', () => {
		expect(LIB.books[1]).toEqual({ id: 25326, title: `${VOL} 1`, author: 'Giorgio Vasari', link: 'https://www.gutenberg.org/ebooks/25326', year: 1550, words: 3000, works: [3] })
		expect(LIB.works[0]).toMatchObject({ id: 1, image: '/__catalog/museum/media/1-0.webp', thumb: '/__catalog/museum/media/1-0-thumb.webp', department: 'european-paintings', tags: ['landscapes', 'men'] })
		expect(LIB.works[5].artist).toBeNull()
	})
})

describe('the page tree', () => {
	const tree = buildTree(LIB)
	const store = new Tree(tree)
	const kids = (id: string) => store.children(id).map((n) => n.id)

	it('has the wiki, its authors by surname, a page per book and the editor pages', () => {
		expect(tree[0]).toMatchObject({ id: 'wiki', parent: null, title: 'Art Library' })
		expect(kids('wiki')).toEqual(['author-clive-bell', 'author-giorgio-vasari', 'author-oscar-wilde', 'block-sampler', 'media', 'coming-soon'])
		expect(kids('author-giorgio-vasari')).toEqual(['book-25326', 'book-25759', 'book-26860'])
		expect(kids('book-16917')).toEqual(['passage-1', 'passage-2', 'book-16917-about'])
		expect(kids('book-25759')).toEqual(['book-25759-volumes', 'passage-4', 'book-25759-about'])
		// Every one is a page node of the tree, ordered by keys made up front (none changed on load).
		expect(new Set(tree.map((n) => n.kind))).toEqual(new Set(['page']))
		expect(store.all()).toEqual(tree)
	})

	it('nests a series volume by volume: Vasari → Vol. 1 → Volumes → Vol. 2 → Vol. 3', () => {
		expect(store.path(ids.volume(25326, 26860)).map((n) => n.title)).toEqual(['Art Library', 'Giorgio Vasari', `${VOL} 1`, 'Volumes', `${VOL} 2`, `${VOL} 3`])
		expect(kids('book-26860-volumes')).toEqual([])
		expect(kids('book-16917')).not.toContain('book-16917-volumes')
	})

	it('has unique ids, and every parent comes before its pages', () => {
		const seen = new Set<string>()
		for (const n of tree) {
			expect(seen.has(n.id)).toBe(false)
			if (n.parent) expect(seen.has(n.parent)).toBe(true)
			seen.add(n.id)
		}
	})

	it('is the same every time', () => {
		expect(buildTree(LIB)).toEqual(tree)
		for (const n of tree) expect(docFor(n, ALL)).toEqual(docFor(n, ALL))
	})

	it('makes a valid document for every page, a passage before its text has loaded and after', () => {
		for (const data of [LIB, ALL, { ...LIB, bodies: () => false as const }] as WikiData[]) {
			for (const n of tree) {
				const d = docFor(n, data)
				expect(d, n.id).not.toBeNull()
				expect(() => check(d!, n.id), n.id).not.toThrow()
			}
		}
		expect(docFor({ id: 'new-1', parent: 'wiki', order: 'V', title: '', kind: 'page', role: 'blank', icon: 'lucide:file-text' } satisfies PageNode, LIB)).toBeNull()
	})

	it('places every page inside a page as a page block in its text, in the tree’s order', () => {
		const blocks = (json: Json | null, into: string[] = []): string[] => {
			if (json?.type === 'page') into.push(String(json.attrs?.page))
			for (const k of json?.content ?? []) blocks(k, into)
			return into
		}
		for (const n of tree) expect(blocks(docFor(n, ALL)), n.id).toEqual(kids(n.id))
	})
})

describe('page icons', () => {
	it('a book’s page has its first plate as its icon; the other sample pages a Lucide icon', () => {
		const tree = buildTree(LIB)
		expect(tree.find((n) => n.id === ids.book(16917))!.icon).toEqual({ type: 'picture', src: '/__catalog/museum/media/1-0-thumb.webp', title: 'Art' })
		expect(tree.find((n) => n.id === ids.passage(2))!.icon).toEqual({ type: 'picture', src: '/__catalog/museum/media/2-0-thumb.webp', title: 'Wheat Fields' })
		expect(tree.find((n) => n.id === ids.wiki)!.icon).toBe('lucide:book-open')
	})
})

describe('the pages', () => {
	const tree = buildTree(LIB)
	const at = (id: string, data: WikiData = ALL) => docFor(tree.find((n) => n.id === id)!, data)!

	it('a book page has every block and mark the brief asks for', () => {
		const kinds = types(at('book-25326'))
		for (const k of ['image', 'heading1', 'heading2', 'heading3', 'blockquote', 'list:bullet', 'list:ordered', 'list:todo', 'code_block', 'horizontal_rule', 'table', 'mention', 'mark:strong', 'mark:em', 'mark:underline', 'mark:strikethrough', 'mark:code', 'mark:link']) expect(kinds, k).toContain(k)
	})

	it('marks a plate whose maker is unknown, and nests the series', () => {
		expect(JSON.stringify(at('book-174'))).toContain('(maker unknown)')
		const series = at('book-25759').content!.filter((b) => b.type === 'flat_list_item' && b.attrs?.kind === 'bullet' && (b.content?.[0]?.type === 'mention' || b.content?.[0]?.text?.startsWith(VOL)))
		expect(series.map((r) => r.attrs?.depth)).toEqual([0, 1, 2])
	})

	it('mentions the other books by the same author and on the same subject', () => {
		const mentions = (json: Json, into: string[] = []): string[] => {
			if (json.type === 'mention') into.push(String(json.attrs?.id))
			for (const k of json.content ?? []) mentions(k, into)
			return into
		}
		expect(mentions(at('book-25326'))).toEqual(expect.arrayContaining(['page:book-25759', 'page:book-26860', 'page:author-giorgio-vasari']))
		// Art and Dorian Gray are both mostly landscapes.
		expect(mentions(at('book-16917'))).toContain('page:book-174')
	})

	it('the Block sampler has one of every block type and mark in the schema (but video, still to come)', () => {
		const kinds = types(at('block-sampler'))
		// The unsupported nodes are never saved: they hold a node the schema lacks, which is saved as itself.
		const all = Object.keys(schema.nodes).filter((n) => !['doc', 'text', 'video', 'heading', 'flat_list_item', 'unsupported_block', 'unsupported_inline'].includes(n))
		for (const n of [...all, 'heading1', 'heading2', 'heading3', 'list:bullet', 'list:ordered', 'list:todo']) expect(kinds, n).toContain(n)
		for (const m of Object.keys(schema.marks)) expect(kinds, m).toContain(`mark:${m}`)
		expect([...kinds].some((k) => !k.includes(':') && !/^heading\d$/.test(k) && !(k in schema.nodes)), 'a block the schema lacks').toBe(true)
	})

	it('Media has pictures and an embed', () => {
		const kinds = types(at('media'))
		expect(kinds).toContain('image')
		expect(kinds).toContain('embed')
	})

	it('a passage waits for its text, then shows its work and the passage, mentions of what has no page as text', () => {
		expect(JSON.stringify(at('passage-1', LIB))).toContain('Loading')
		expect(JSON.stringify(at('passage-1', { ...LIB, bodies: () => false }))).toContain('isn’t on this computer')
		const d = at('passage-1')
		check(d)
		expect(d.content![0]).toEqual({ type: 'image', attrs: { src: '/__catalog/museum/media/1-0.webp', alt: 'The Harvesters' } })
		expect(types(d)).not.toContain('mention')
		expect(JSON.stringify(d)).toContain('A Painter')
		for (const k of ['heading2', 'heading3', 'blockquote', 'mark:em', 'mark:link']) expect(types(d), k).toContain(k)
	})
})

const DIR = process.env.MUSEUM_DIR || resolve(__dirname, '../../.data/museum/app')
const has = existsSync(join(DIR, 'books.json'))
describe.skipIf(!has)('the real data', () => {
	// skipIf skips the tests, not this body: without the data (a fresh clone, CI) there is nothing to read.
	const read = (file: string) => (has ? JSON.parse(readFileSync(join(DIR, file), 'utf8')) : {})
	const lib: Library = { books: booksFrom(read('books.json')), works: worksFrom(read('artworks.json')) }
	const tree = buildTree(lib)

	it('makes a page for every book and every passage, five or more levels deep in places', () => {
		const store = new Tree(tree)
		expect(tree.filter((n) => n.role === 'book')).toHaveLength(lib.books.length)
		expect(tree.filter((n) => n.role === 'passage')).toHaveLength(lib.books.reduce((n, b) => n + b.works.length, 0))
		const deepest = Math.max(...tree.map((n) => store.path(n.id).length))
		// Even a book's 40-odd passages need only short keys.
		expect(Math.max(...tree.map((n) => n.order.length))).toBeLessThanOrEqual(3)
		expect(deepest).toBeGreaterThanOrEqual(5)
	})

	it('every page is a valid document, passages with their text', () => {
		const bodies = read('bodies.json')
		const data = { ...lib, bodies: (n: number) => bodyFrom(bodies, n) }
		for (const n of tree) {
			const d = docFor(n, data)
			if (d) check(d, n.id)
		}
	})
})
