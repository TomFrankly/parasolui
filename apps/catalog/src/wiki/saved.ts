/**
 * What the Pages section keeps in this browser (`parasol-catalog:pages`), and how it lays over the
 * sample tree. The sample pages are made again from the data on every visit, so only what changed
 * is kept: each sample page's changed fields (title, place, trash), the pages added here in full,
 * and the section's own things (covers with their framing, cover heights, which texts were
 * edited, which sidebar rows are open).
 *
 * Version 1 (before the node tree) kept `titles` and added pages with no `order` and
 * `kind: 'blank'`; `migrate` turns it into version 2.
 */
import type { Picture } from '@parasolui/ui/picture'
import type { CoverHeight } from '@parasolui/ui/cover'
import type { PageNode } from './tree'

export type Saved = {
	v: 2
	/** A sample page's fields that differ from the sample (title, parent, order, trashed). */
	changed: Record<string, Partial<PageNode>>
	/** Pages added in this browser, whole. */
	added: PageNode[]
	covers: Record<string, Picture | null>
	/** Each page's cover height, once changed (the cover's ⋯ menu or its drag edge). */
	heights: Record<string, CoverHeight>
	/** Pages whose text has been edited (each kept under its own key). */
	edited: string[]
	open: string[]
}

export const blank = (): Saved => ({ v: 2, changed: {}, added: [], covers: {}, heights: {}, edited: [], open: ['wiki'] })

type V1 = { titles?: Record<string, string>; added?: { id: string; parent: string | null; title: string; kind?: string; icon?: PageNode['icon'] }[] }

/** Brings what was saved up to version 2 (a saved value merged over `blank()`, so every field is there). */
export function migrate(saved: Saved & V1): Saved {
	if (saved.v === 2 && !saved.titles) return saved
	const { titles = {}, added = [], ...rest } = saved
	const changed: Saved['changed'] = { ...rest.changed }
	for (const [id, title] of Object.entries(titles)) changed[id] = { ...changed[id], title }
	// No order yet: the tree gives each one a key after its siblings, in the order they were added.
	const pages = (added as (PageNode | NonNullable<V1['added']>[number])[]).map((n): PageNode => ('role' in n ? n : { id: n.id, parent: n.parent, title: n.title, ...(n.icon && { icon: n.icon }), kind: 'page', role: 'blank', order: '' }))
	return { ...rest, v: 2, changed, added: pages }
}

/** The tree's nodes: the samples with this browser's changes on top, then the added pages. */
export function overlay(sample: PageNode[], saved: Saved): PageNode[] {
	const known = new Set(sample.map((n) => n.id))
	return [...sample.map((n) => (saved.changed[n.id] ? { ...n, ...saved.changed[n.id] } : n)), ...saved.added.filter((n) => !known.has(n.id))]
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Keeps one node's change: a sample page's differing fields, or an added page whole (or gone when it's gone). */
export function record(saved: Saved, id: string, sample: PageNode | undefined, node: PageNode | undefined) {
	if (sample) {
		if (!node) return // The section never deletes a sample page for good.
		const diff: Partial<PageNode> = {}
		for (const k of new Set([...Object.keys(sample), ...Object.keys(node)]) as Set<keyof PageNode>) {
			if (!same(sample[k], node[k])) (diff as Record<string, unknown>)[k] = node[k] ?? null
		}
		if (Object.keys(diff).length) saved.changed[id] = diff
		else delete saved.changed[id]
		return
	}
	const at = saved.added.findIndex((n) => n.id === id)
	if (!node) {
		if (at >= 0) saved.added.splice(at, 1)
	} else if (at >= 0) saved.added[at] = node
	else saved.added.push(node)
}
