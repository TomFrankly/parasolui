// The Pages section's store (store.ts) behind a lazy node tree: the tree holds only what's
// read, and moves, added pages, trash and search still come out as they would with every page loaded.
import { describe, expect, it } from 'vitest'
import { Tree, pagesService } from '@parasolui/tree'
import { blank, record, type Saved } from './saved'
import { PageStore } from './store'
import { buildTree, type PageNode } from './tree'
import type { Artwork, Book, Library } from './data'

const book = (id: number, title: string, author: string, works: number[]): Book => ({ id, title, author, link: '', year: null, words: 0, works })
const work = (id: number, title: string) => ({ id, title, image: `media/${id}-0.webp`, thumb: `media/${id}-0-thumb.webp`, tags: [] }) as unknown as Artwork
const LIB: Library = {
	books: [book(1, 'Modern Painters, Vol. 1', 'John Ruskin', [11]), book(2, 'Modern Painters, Vol. 2', 'John Ruskin', [12]), book(3, 'Modern Painters, Vol. 3', 'John Ruskin', [13]), book(4, 'Art', 'Clive Bell', [14])],
	works: [work(11, 'The Harvesters'), work(12, 'Wheat Fields'), work(13, 'Cypresses'), work(14, 'Irises')],
}

/** The section's wiring: a store over the samples and a save, a lazy tree over the store, changes recorded. */
function open(saved: Saved = blank()) {
	const store = new PageStore(() => saved)
	store.plant(buildTree(LIB))
	const rank = (n: { id: string }) => Number(store.node(n.id)?.role === 'volume')
	const tree = new Tree<PageNode>([], {
		fetch: (parent) => store.children(parent),
		fetchNode: (id) => {
			const n = store.node(id)
			return n ? [n] : []
		},
		search: (q, { limit }) => store.search(q, limit, rank),
		hasChildren: (n) => store.hasChildren(n.id),
	})
	tree.subscribe((e) => e.type !== 'load' && e.ids.forEach((id) => record(saved, id, store.sample(id), tree.has(id) ? tree.get(id) : undefined)))
	return { store, tree, saved, pages: pagesService(tree, { rank }) }
}
const ids = (list: readonly { id: string }[]) => list.map((n) => n.id)

describe('the Pages section’s lazy tree', () => {
	it('loads the sidebar a level at a time, and knows a row has pages without loading them', () => {
		const { store, tree } = open()
		expect(ids(tree.children(null))).toEqual(['wiki'])
		expect(ids(tree.children('wiki'))).toEqual(['author-clive-bell', 'author-john-ruskin', 'block-sampler', 'media', 'coming-soon'])
		expect(tree.hasChildren('author-john-ruskin')).toBe(true)
		expect(tree.hasChildren('media')).toBe(false)
		expect(tree.size).toBe(6)
		expect(store.size).toBeGreaterThan(20)
	})

	it('opens a deep page by its id, loading only its parents', () => {
		const { tree } = open()
		expect(tree.path('book-1-vol-3').map((n) => n.title)).toEqual(['Art Library', 'John Ruskin', 'Modern Painters, Vol. 1', 'Volumes', 'Modern Painters, Vol. 2', 'Modern Painters, Vol. 3'])
		expect(tree.size).toBe(6)
	})

	it('finds a page nobody has opened, a book’s own page before its volume pages', () => {
		const { tree, pages } = open()
		expect(ids(pages.search('vol. 3'))).toEqual(['book-3', 'book-1-vol-3', 'book-2-vol-3'])
		expect(pages.path('book-2-vol-3').at(-2)?.title).toBe('Volumes')
		expect(tree.size).toBeLessThan(15)
	})

	it('a moved, renamed, added or trashed page shows where it is now on the next visit', () => {
		const first = open()
		first.tree.children('wiki')
		first.tree.move('media', 'author-john-ruskin', { after: null })
		first.tree.rename('author-clive-bell', 'Clive Bell!')
		const added = first.tree.create({ kind: 'page', title: 'Mine', role: 'blank' } as PageNode, { parent: 'author-clive-bell' })
		first.tree.trash('coming-soon')

		const again = open(JSON.parse(JSON.stringify(first.saved)))
		expect(ids(again.tree.children('wiki'))).toEqual(['author-clive-bell', 'author-john-ruskin', 'block-sampler'])
		expect(again.tree.get('author-clive-bell')?.title).toBe('Clive Bell!')
		expect(ids(again.tree.children('author-john-ruskin'))[0]).toBe('media')
		expect(ids(again.tree.children('author-clive-bell')).at(-1)).toBe(added.id)
		expect(again.tree.hasChildren('author-john-ruskin')).toBe(true)
		expect(ids(again.pages.search('coming'))).toEqual([])
		expect(ids(again.pages.search('mine'))).toEqual([added.id])
	})

	it('a page deleted for good stays gone', () => {
		const { tree, saved } = open()
		tree.children('wiki')
		const made = tree.create({ kind: 'page', title: 'Temp', role: 'blank' } as PageNode, { parent: 'wiki' })
		tree.purge(made.id)
		expect(saved.added).toEqual([])
		expect(tree.get(made.id)).toBeUndefined()
	})
})
