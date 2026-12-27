// The rows say what a plain reading of the tree says, whatever changed; and an arrow key works out
// the row it leaves and the row it reaches, however many there are.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, tick, unmount } from 'svelte'
import { SvelteMap } from 'svelte/reactivity'
import { treeRows, type TreeNode, type TreeRow, type TreeSection } from '../../tree-ops'
import Tree from './tree.svelte'

/** Attributes the rows' effects work out, whether or not they then change. */
const worked = vi.hoisted(() => ({ out: 0 }))
vi.mock('svelte/internal/client', async (real) => {
	const svelte = await real<{ set_attribute(...a: unknown[]): void }>()
	return { ...svelte, set_attribute: (...a: unknown[]) => (worked.out++, svelte.set_attribute(...a)) }
})

globalThis.ResizeObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
} as typeof ResizeObserver

let app: Record<string, unknown> | undefined
const host = document.createElement('div')
afterEach(async () => {
	if (app) await unmount(app)
	app = undefined
	host.remove()
})
function draw(first: TreeSection[], open?: string) {
	document.body.append(host)
	const held = new SvelteMap<string, unknown>([['tree', first], ['current', open]])
	const props = {
		label: 'Pages',
		get tree() {
			return held.get('tree') as TreeSection[]
		},
		set tree(to) {
			held.set('tree', to)
		},
		get current() {
			return held.get('current') as string | undefined
		},
		set current(to) {
			held.set('current', to)
		},
	}
	app = mount(Tree, { target: host, props })
	flushSync()
	return props
}
const items = () => [...host.querySelectorAll<HTMLElement>('[role=treeitem]')]
const press = async (key: string) => {
	document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
	for (let i = 0; i < 3; i++) await tick()
}

describe('Tree', () => {
	it('draws each row as the tree is now', async () => {
		let s = 7
		const rnd = (n: number) => ((s = (s * 1664525 + 1013904223) >>> 0), Math.floor((s / 2 ** 32) * n))
		let id = 0
		const node = (deep = 0): TreeNode => ({ id: `n${id++}`, label: ['Ana', 'Çi', '', 'zed'][rnd(4)], ...(deep < 2 && rnd(3) === 0 ? { children: [node(deep + 1), node(deep + 1)] } : {}) })
		const all = (t: TreeSection[]) => {
			const out: TreeNode[] = []
			const go = (l: TreeNode[]) => l.forEach((n) => (out.push(n), go(n.children ?? [])))
			t.forEach((x) => go(x.nodes))
			return out
		}
		const props = draw([{ id: 'a', label: 'A', nodes: Array.from({ length: 5 }, () => node()) }, { id: 'b', nodes: [node(), node()] }])
		const open = new Map<string, boolean>()
		const isOpen = (key: string) => open.get(key) ?? key.startsWith('section:')
		for (let step = 0; step < 100; step++) {
			const nodes = all(props.tree)
			const what = rnd(7)
			if (what < 2) {
				// Folds or opens a row.
				const rows = items().filter((x) => x.hasAttribute('aria-expanded'))
				const row = rows[rnd(rows.length)]
				row?.querySelector<HTMLElement>('[data-twisty]')!.click()
				const key = row?.dataset.testid?.slice('tree-row-'.length)
				if (key) open.set(key, !isOpen(key))
			} else if (what === 2) props.current = ['gone', undefined, ...nodes.map((n) => n.id)][rnd(nodes.length + 2)]
			else if (what === 3) {
				// A name changed in place, in a new list.
				if (nodes.length) nodes[rnd(nodes.length)].label = `new ${step}`
				props.tree = [...props.tree]
			} else if (what === 4) props.tree = props.tree.map((x) => (rnd(2) ? { ...x, nodes: [...x.nodes].reverse() } : x))
			else if (what === 5) props.tree = props.tree.map((x) => ({ ...x, nodes: rnd(3) ? [node(), ...x.nodes] : x.nodes.slice(1) }))
			else if (items().length) {
				const row = items()[rnd(items().length)]
				row.focus()
				await press(['ArrowDown', 'ArrowUp', 'Home', 'End'][rnd(4)])
			}
			flushSync()
			const said = (r: TreeRow) => [r.key, r.kind === 'section' ? r.section.label : r.node.label, r.level, r.setsize, r.posinset, r.kind === 'section' || r.node.children?.length ? isOpen(r.key) : null, r.key === props.current]
			const drawn = items().map((x) => [x.dataset.testid!.slice('tree-row-'.length), x.querySelector('.parasol-tree-label')!.textContent, ...['aria-level', 'aria-setsize', 'aria-posinset'].map((a) => Number(x.getAttribute(a))), x.hasAttribute('aria-expanded') ? x.getAttribute('aria-expanded') === 'true' : null, x.getAttribute('aria-current') === 'page' && x.getAttribute('aria-selected') === 'true'])
			expect(drawn).toEqual(treeRows(props.tree, isOpen).map(said))
			expect(items().filter((x) => x.tabIndex === 0)).toHaveLength(items().length ? 1 : 0)
		}
	})

	it('draws two rows again for an arrow key or another open item, not all of them', async () => {
		const drawn = async (n: number) => {
			const props = draw([{ id: 'a', nodes: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `Page ${i}` })) }], 'p1')
			items()[2].focus()
			await tick()
			worked.out = 0
			await press('ArrowDown')
			const arrow = worked.out
			expect(document.activeElement).toBe(items()[3])
			expect(items().filter((x) => x.tabIndex === 0)).toEqual([items()[3]])
			worked.out = 0
			props.current = 'p5'
			flushSync()
			const open = worked.out
			await unmount(app!)
			app = undefined
			return { arrow, open }
		}
		const few = await drawn(20)
		expect(few.arrow).toBeGreaterThan(0)
		expect(await drawn(100)).toEqual(few)
	})
})
