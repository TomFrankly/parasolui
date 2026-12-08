/**
 * The Pages section's state: the sample pages made from the museum data (tree.ts, generate.ts) in
 * Parasol UI's node tree (@parasolui/tree), with this browser's edits on top. A page's text is kept under its
 * own key once it's edited (`parasol-catalog:page:<id>`); every other change (titles, added pages,
 * moves, trash, covers with their framing and height, the sidebar's open rows) is kept together
 * (`parasol-catalog:pages`, saved.ts). Reset sample pages drops all of it.
 *
 * The tree loads lazily: it starts empty and asks the store (store.ts) for a level when a
 * sidebar row opens, for a page and its parents when one is opened by its address or a link, and
 * for matches when `@` searches. So it proves @parasolui/tree's loader the way a server-backed app uses it.
 */
import { persisted } from '@parasolui/ui/persisted.svelte'
import type { Picture } from '@parasolui/ui/picture'
import type { CoverHeight } from '@parasolui/ui/cover'
import { isKey, keyBetween, pagesService, type PagesService, type Place } from '@parasolui/tree'
import { ReactiveTree } from '@parasolui/tree/svelte'
import { BASE, booksFrom, worksFrom, type Library } from './data'
import { bodyFrom, docFor } from './generate'
import { blank, migrate, record, type Saved } from './saved'
import { PageStore } from './store'
import { buildTree, type PageNode } from './tree'
import type { IconValue } from '@parasolui/ui/icon-value'

const DOC_KEY = 'parasol-catalog:page:'
const saved = persisted<Saved>('parasol-catalog:pages', blank())
saved.current = migrate(saved.current)

function readDoc(id: string): unknown {
	try {
		const raw = localStorage.getItem(DOC_KEY + id)
		return raw === null ? undefined : JSON.parse(raw)
	} catch {
		return undefined
	}
}
function writeDoc(id: string, doc: unknown) {
	try {
		localStorage.setItem(DOC_KEY + id, JSON.stringify(doc))
	} catch {
		// Remembering is a convenience.
	}
}

class Pages {
	status = $state<'idle' | 'loading' | 'ready' | 'missing'>('idle')
	lib = $state.raw<Library>({ books: [], works: [] })
	/** The open page. */
	current = $state('wiki')
	/** Goes up by one on Reset, so open editors start over from the sample text. */
	rev = $state(0)
	/** Every page, sample and added, as this browser has them: what the tree loads from. */
	readonly store = new PageStore(() => saved.current)
	/** Rank for equally good search matches: a book's own page before the volume pages that copy its title. */
	private rank = (n: { id: string }): number => Number((this.tree.get(n.id) ?? this.store.node(n.id))?.role === 'volume')
	/** The pages read so far, in one node tree that loads the rest from the store when they're read. */
	readonly tree: ReactiveTree<PageNode> = new ReactiveTree<PageNode>([], {
		fetch: (parent) => this.store.children(parent),
		fetchNode: (id) => {
			const n = this.store.node(id)
			return n ? [n] : []
		},
		search: (query, { limit }) => this.store.search(query, limit, this.rank),
		hasChildren: (n) => this.store.hasChildren(n.id),
	})
	/**
	 * The tree as an editor sees it: `@` page search, and the page blocks, which draw a
	 * page's own icon and report deletes, moves and new pages back to the tree.
	 */
	readonly service: PagesService = {
		...pagesService(this.tree, {
			open: (id) => this.go(id),
			rank: this.rank,
		}),
		// A page made from the editor (`/page`) is a blank page like one added from the sidebar.
		create: (parent, init = {}) => this.make(parent, { title: init.title, ...(init.after !== undefined && { after: init.after }) }),
	}
	/** bodies.json once it has loaded (the passages' text): undefined before it's asked for, null while it loads, false when it can't. */
	private bodies = $state.raw<unknown>(undefined)

	readonly page = $derived(this.tree.get(this.current) ?? null)

	constructor() {
		// Every change to the tree is kept: a sample page's changed fields, an added page whole.
		this.tree.subscribe((e) => {
			if (e.type === 'load') return
			for (const id of e.ids) record(saved.current, id, this.store.sample(id), this.tree.has(id) ? this.tree.get(id) : undefined)
		})
	}

	/** Fetches the data the first time the section is shown. */
	load() {
		if (this.status !== 'idle') return
		this.status = 'loading'
		Promise.all([museumJson('books.json'), museumJson('artworks.json')])
			.then(([books, works]) => {
				this.lib = { books: booksFrom(books), works: worksFrom(works) }
				this.plant(buildTree(this.lib))
				this.status = 'ready'
				// A page opened by its address before the tree was in: its rows open now.
				this.go(this.current)
			})
			.catch(() => (this.status = 'missing'))
	}

	/**
	 * Fills the store: the samples, this browser's changes on top. The tree starts empty and loads
	 * what's read. Added pages saved with no order key (a version 1 save) get one now, after their
	 * siblings in the order they were added.
	 */
	private plant(sample: PageNode[]) {
		this.store.plant(sample)
		for (const n of saved.current.added.filter((a) => !isKey(a.order))) {
			const last = this.store.children(n.parent).reduce<string | null>((max, m) => (m.id !== n.id && isKey(m.order) && (max === null || m.order > max) ? m.order : max), null)
			record(saved.current, n.id, undefined, { ...n, order: keyBetween(last, null) })
		}
		this.tree.load([])
	}

	/** The pages inside a page (the top level for null), in order. */
	children = (id: string | null) => this.tree.children(id)
	/** Whether a page has pages inside, without loading them. */
	hasChildren = (id: string) => this.tree.hasChildren(id)
	get = (id: string) => this.tree.get(id)
	path = (id: string) => this.tree.path(id)
	title = (id: string) => this.tree.get(id)?.title || 'Untitled'

	/** The page's text: this browser's edit, else the sample text (null: empty). */
	doc(id: string): unknown {
		void this.rev
		if (saved.current.edited.includes(id)) {
			const mine = readDoc(id)
			if (mine !== undefined) return mine
		}
		const node = this.tree.get(id)
		if (!node) return null
		if (node.role === 'passage') this.loadBodies()
		return docFor(node, { ...this.lib, bodies: (n) => (this.bodies === false ? false : bodyFrom(this.bodies, n)) })
	}
	setDoc(id: string, doc: unknown) {
		writeDoc(id, doc)
		if (!saved.current.edited.includes(id)) saved.current.edited.push(id)
	}

	/** Every passage's text (bodies.json, about 10 MB), fetched once when the first passage is shown. */
	private loadBodies() {
		if (this.bodies !== undefined) return
		this.bodies = null
		museumJson('bodies.json')
			.then((all) => (this.bodies = all))
			.catch(() => (this.bodies = false))
	}

	cover(id: string): Picture | null {
		const mine = saved.current.covers[id]
		if (mine !== undefined) return mine
		const src = this.tree.get(id)?.cover
		return src ? { src, focus: [0.5, 0.35] } : null
	}
	setCover(id: string, picture: Picture | null) {
		saved.current.covers[id] = picture
	}

	coverHeight = (id: string): CoverHeight | undefined => saved.current.heights?.[id]
	setCoverHeight(id: string, height: CoverHeight) {
		const kept = { ...(height.size !== undefined && { size: height.size }), ...(height.collapsed && { collapsed: true }) }
		saved.current.heights ??= {}
		if (Object.keys(kept).length) saved.current.heights[id] = kept
		else delete saved.current.heights[id]
	}

	rename(id: string, title: string) {
		this.tree.rename(id, title)
	}

	/** The page's icon changed in its header (null: Remove). */
	setIcon(id: string, icon: IconValue | null) {
		this.tree.update(id, { icon: icon ?? undefined })
	}

	/** A new empty page inside `parent` (or at the top), last, opened. */
	add(parent: string | null): string {
		const id = this.make(parent)
		this.go(id)
		return id
	}

	/** A new blank page inside `parent` (or at the top), last unless `place` says; its parent's row opens. */
	private make(parent: string | null, init: { title?: string } & Place = {}): string {
		const { title = '', ...place } = init
		const id = `page-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
		// No icon, as a new page in Notion: Add icon in its header, the page glyph in the sidebar.
		this.tree.create({ id, title, kind: 'page', role: 'blank' }, { parent, ...place })
		if (parent) this.setOpen(parent, true)
		return id
	}

	/** Opens a page, showing it in the sidebar (its parents' rows open). */
	go(id: string) {
		this.current = id
		for (const n of this.path(id).slice(0, -1)) this.setOpen(n.id, true)
	}

	isOpen = (id: string) => saved.current.open.includes(id)
	setOpen(id: string, on: boolean) {
		const all = saved.current.open
		const at = all.indexOf(id)
		if (on && at < 0) all.push(id)
		else if (!on && at >= 0) all.splice(at, 1)
	}

	/** Drops every edit, title, cover and added page in this browser. */
	reset() {
		for (const id of saved.current.edited) {
			try {
				localStorage.removeItem(DOC_KEY + id)
			} catch {
				// Nothing kept.
			}
		}
		saved.current = blank()
		this.tree.load([])
		if (!this.tree.has(this.current)) this.current = 'wiki'
		this.rev++
	}
}

/** One of the museum data's files, parsed. */
const museumJson = (file: string): Promise<unknown> => fetch(`${BASE}/${file}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status)))

export const pages = new Pages()
