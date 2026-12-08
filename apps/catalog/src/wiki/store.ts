/**
 * Where the Pages section's pages are kept, as a server or a database would keep them: the sample
 * pages (tree.ts) with this browser's changes on top (saved.ts). The section's node tree holds only
 * what's been read, and asks this store for the rest one level, one page or one search at a time
 * (@parasolui/tree's loader: `fetch`, `fetchNode`, `search`, `hasChildren`). So the sidebar loads an
 * author's books when the author is opened, a page opened by its address loads only its parents,
 * and `@` finds a volume page nobody has opened.
 *
 * Pure: nothing here knows about Svelte or the browser.
 */
import { titleMatch } from '@parasolui/tree'
import type { Saved } from './saved'
import type { PageNode } from './tree'

export class PageStore {
	#sample = new Map<string, PageNode>()
	#kids = new Map<string | null, PageNode[]>()

	/** `saved` is read on every call, so the store always answers with this browser's latest changes. */
	constructor(private saved: () => Saved) {}

	/** The sample pages, parents before their pages (buildTree). */
	plant(sample: PageNode[]) {
		this.#sample = new Map(sample.map((n) => [n.id, n]))
		this.#kids = new Map()
		for (const n of sample) {
			const list = this.#kids.get(n.parent) ?? []
			list.push(n)
			this.#kids.set(n.parent, list)
		}
	}

	/** A sample page as the sample has it (what saved.ts compares against). */
	sample = (id: string): PageNode | undefined => this.#sample.get(id)
	get size() {
		return this.#sample.size + this.saved().added.length
	}

	/** A page as it is now: the sample with this browser's changes, or a page added here. */
	node(id: string): PageNode | undefined {
		const s = this.#sample.get(id)
		const saved = this.saved()
		if (!s) return saved.added.find((n) => n.id === id)
		const diff = saved.changed[id]
		return diff ? { ...s, ...diff } : s
	}

	/** The pages inside `parent` now (moved ones where they went, trashed ones too: the tree hides those). */
	children(parent: string | null): PageNode[] {
		const saved = this.saved()
		const ids = new Set((this.#kids.get(parent) ?? []).map((n) => n.id))
		for (const [id, diff] of Object.entries(saved.changed)) if ('parent' in diff) ids.add(id)
		for (const n of saved.added) if (n.parent === parent) ids.add(n.id)
		const out: PageNode[] = []
		for (const id of ids) {
			const n = this.node(id)
			if (n && n.parent === parent) out.push(n)
		}
		return out
	}

	hasChildren = (id: string): boolean => this.children(id).some((n) => n.trashed == null)

	/** Pages whose title has the text, best first, `rank` breaking ties (the tree drops trashed ones). */
	search(query: string, limit: number, rank: (n: PageNode) => number = () => 0): PageNode[] {
		const hits: { n: PageNode; s: number; r: number }[] = []
		const consider = (n: PageNode | undefined) => {
			const s = n && n.trashed == null ? titleMatch(n.title, query) : -1
			if (n && s >= 0) hits.push({ n, s, r: rank(n) })
		}
		for (const id of this.#sample.keys()) consider(this.node(id))
		for (const n of this.saved().added) consider(n)
		return hits
			.sort((a, b) => a.s - b.s || a.r - b.r)
			.slice(0, limit)
			.map((h) => h.n)
	}
}
