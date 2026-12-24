// TreeList's `immutable`: the same page as without it, whatever changes in the tree, with only the changed rows drawn again.
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { SvelteSet } from 'svelte/reactivity'
import type { TreeNode } from '@parasolui/tree'
import { ReactiveTree } from '@parasolui/tree/svelte'
import { afterEach, describe, expect, it } from 'vitest'
import Fixture from './TreeListImmutableFixture.test.svelte'

afterEach(cleanup)

const page = (which: string) =>
	screen
		.getByTestId(which)
		.innerHTML.replace(/<!--.*?-->/g, '')
		// Ids each row makes for itself.
		.replace(/\b(id|for|aria-[a-z]+)="[^"]*\d[^"]*"/g, (m) => (/^aria-(level|posinset|setsize)/.test(m) ? m : m.replace(/\d+/g, '#')))

describe('TreeList with `immutable`', () => {
	it('draws the same page as without it', async () => {
		let s = 5
		const rnd = (n: number) => ((s = (s * 1664525 + 1013904223) >>> 0), Math.floor((s / 2 ** 32) * n))
		let made = 0
		const some = (): Omit<TreeNode, 'id' | 'parent' | 'order'> & { id: string } => ({ id: `n${made++}`, kind: 'page', title: ['Ana', 'Çi', '', 'zed 👩‍💻'][rnd(4)] })
		const tree = new ReactiveTree()
		const open = new SvelteSet<string>()
		const at = $state<{ page: string | null }>({ page: null })
		for (let i = 0; i < 12; i++) tree.create({ ...some(), parent: i > 5 ? `n${rnd(6)}` : null })
		render(Fixture, { tree, open, at })
		let rows = 0
		let moved = 0
		for (let step = 0; step < 600; step++) {
			const ids = tree.all().map((n) => n.id)
			const id = ids[rnd(ids.length)]
			const what = rnd(9)
			if (what < 2) tree.rename(id, `new ${step}`)
			else if (what === 2) tree.create({ ...some(), parent: rnd(2) && !tree.isTrashed(id) ? id : null })
			else if (what === 3) {
				if (tree.move(id, [null, ...ids][rnd(ids.length + 1)], { index: rnd(3) })) moved++
			} else if (what === 4 && ids.length > 8) rnd(2) ? tree.trash(id) : tree.purge(id)
			else if (what === 5) tree.restore(id)
			else if (what === 6) at.page = id
			else if (what === 7 && !rnd(6)) tree.load(tree.all().map((n) => ({ ...n })))
			else open.has(id) ? open.delete(id) : open.add(id)
			flushSync()
			await tick()
			expect(page('immutable')).toBe(page('plain'))
			rows += screen.getByTestId('immutable').querySelectorAll('[data-tree-node]').length
		}
		expect(rows).toBeGreaterThan(3000)
		expect(moved).toBeGreaterThan(20)
	})

	it('draws one row again for a letter in a title, however many are open', () => {
		const letter = (n: number) => {
			const tree = new ReactiveTree(Array.from({ length: n }, (_, i): TreeNode => ({ id: `p${i}`, kind: 'page', title: `Page ${i}`, parent: null, order: '' })))
			const drawn = { true: [] as string[], false: [] as string[] }
			const { unmount } = render(Fixture, { tree, open: new SvelteSet<string>(), at: { page: null }, drew: (immutable, key) => drawn[`${immutable}`].push(key) })
			drawn.true.length = drawn.false.length = 0
			tree.rename('p3', 'Page 3a')
			flushSync()
			unmount()
			return drawn
		}
		expect(letter(10).true).toEqual(['p3'])
		expect(letter(100).true).toEqual(['p3'])
		// Without the promise, every row: one may show something changed in place.
		expect(new Set(letter(100).false).size).toBe(100)
	})
})
