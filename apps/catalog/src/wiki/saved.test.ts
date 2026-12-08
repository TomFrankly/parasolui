// The Pages section's saved changes (saved.ts): version 1 saves still load, and every change to
// the tree is kept as the smallest record that brings it back.
import { describe, expect, it } from 'vitest'
import { Tree } from '@parasolui/tree'
import { blank, migrate, overlay, record, type Saved } from './saved'
import type { PageNode } from './tree'

const sample: PageNode[] = [
	{ id: 'wiki', parent: null, order: 'V', kind: 'page', role: 'wiki', title: 'Art Library', icon: 'lucide:book-open' },
	{ id: 'author-clive-bell', parent: 'wiki', order: 'G', kind: 'page', role: 'author', title: 'Clive Bell', icon: 'lucide:user', author: 'Clive Bell' },
	{ id: 'media', parent: 'wiki', order: 'V', kind: 'page', role: 'media', title: 'Media', icon: 'lucide:image' },
]

/** Loads a saved value as the section does: the tree from the overlay, changes recorded as they happen. */
function open(saved: Saved) {
	const base = new Map(sample.map((n) => [n.id, n]))
	const tree = new Tree(overlay(sample, saved))
	for (const n of [...saved.added]) record(saved, n.id, undefined, tree.get(n.id))
	tree.subscribe((e) => e.ids.forEach((id) => record(saved, id, base.get(id), tree.get(id))))
	return tree
}

describe('saved pages', () => {
	it('brings a version 1 save (titles, added pages with no order) into the tree, in the order they were added', () => {
		const v1 = {
			...blank(),
			covers: { wiki: null },
			edited: ['page-a'],
			titles: { 'author-clive-bell': 'Clive Bell!' },
			added: [
				{ id: 'page-a', parent: 'wiki', title: 'Mine', kind: 'blank', icon: 'lucide:file-text' },
				{ id: 'page-b', parent: 'wiki', title: '', kind: 'blank', icon: 'lucide:file-text' },
			],
		} as unknown as Saved
		const saved = migrate(v1)
		expect(saved).not.toHaveProperty('titles')
		expect(saved.changed).toEqual({ 'author-clive-bell': { title: 'Clive Bell!' } })
		expect(saved.covers).toEqual({ wiki: null })
		expect(saved.edited).toEqual(['page-a'])
		const tree = open(saved)
		expect(tree.children('wiki').map((n) => n.title)).toEqual(['Clive Bell!', 'Media', 'Mine', ''])
		expect(tree.get('page-a')).toMatchObject({ kind: 'page', role: 'blank' })
		// Their keys are kept now, so they don't depend on the samples staying the same.
		expect(saved.added.map((n) => n.order).every((o) => o > 'V')).toBe(true)
		expect(migrate(saved)).toBe(saved)
	})

	it('keeps only what differs from a sample page, and drops it when it’s back as it was', () => {
		const saved = blank()
		const tree = open(saved)
		tree.rename('media', 'Pictures')
		tree.move('media', 'author-clive-bell')
		// Its key happens to be the same in its new parent, so only the title and parent are kept.
		expect(saved.changed.media).toEqual({ title: 'Pictures', parent: 'author-clive-bell' })
		tree.trash('author-clive-bell')
		expect(saved.changed['author-clive-bell']).toEqual({ trashed: expect.any(Number) })
		tree.restore('author-clive-bell')
		expect(saved.changed['author-clive-bell']).toBeUndefined()
		const again = open(structuredClone(saved))
		expect(again.get('media')).toMatchObject({ title: 'Pictures', parent: 'author-clive-bell' })
	})

	it('keeps added pages whole, and forgets them when they’re deleted', () => {
		const saved = blank()
		const tree = open(saved)
		tree.create({ id: 'page-x', kind: 'page', role: 'blank', title: 'X', icon: 'lucide:file-text' }, { parent: 'author-clive-bell' })
		tree.rename('page-x', 'Y')
		expect(saved.added).toEqual([tree.get('page-x')])
		expect(open(structuredClone(saved)).children('author-clive-bell').map((n) => n.title)).toEqual(['Y'])
		tree.purge('page-x')
		expect(saved.added).toEqual([])
	})

	it('keeps a page’s new icon, and a removed one as removed', () => {
		const saved = blank()
		const tree = open(saved)
		const rocket = { type: 'icon', name: 'lucide:rocket', color: 'violet' }
		tree.update('media', { icon: rocket })
		expect(saved.changed.media).toEqual({ icon: rocket })
		tree.update('author-clive-bell', { icon: undefined })
		expect(saved.changed['author-clive-bell']).toEqual({ icon: null })
		const again = open(structuredClone(saved))
		expect(again.get('media')!.icon).toEqual(rocket)
		expect(again.get('author-clive-bell')!.icon ?? undefined).toBeUndefined()
	})
})
