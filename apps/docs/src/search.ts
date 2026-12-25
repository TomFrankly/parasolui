/**
 * Docs search for the command palette: the build's `search.json` (docs-source.mjs `searchIndex`),
 * fetched once, searched in the page with no server. Each result carries its whole preview (the
 * page's section, summary and the lines around the match), so the arrow keys move through results
 * and the preview changes in the same frame, with nothing to load.
 */
import type { Item } from '@parasolui/ui/actions'

export type SearchPage = {
	id: string
	section: string
	title: string
	summary: string
	href: string
	headings: { text: string; id: string }[]
	text: string
}

let index: Promise<SearchPage[]> | undefined

/** The index, fetched the first time it's asked for (and again after a failed fetch). */
export function loadIndex(base: string): Promise<SearchPage[]> {
	return (index ??= fetch(`${base}search.json`)
		.then((r) => (r.ok ? r.json() : Promise.reject(new Error(`search.json: ${r.status}`))))
		.catch((e) => {
			index = undefined
			throw e
		}))
}

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean)

type Lower = { title: string; summary: string; whole: string; headings: string[] }
const lowered = new WeakMap<SearchPage, Lower>()
/** A page's words in lower case, made the first time it's searched: every key typed looks through all of them. */
function lower(p: SearchPage): Lower {
	let l = lowered.get(p)
	if (!l) lowered.set(p, (l = { title: p.title.toLowerCase(), summary: p.summary.toLowerCase(), whole: `${p.title} ${p.summary} ${p.text}`.toLowerCase(), headings: p.headings.map((h) => h.text.toLowerCase()) }))
	return l
}

/** The lines of a page's text around the first of `terms`, for the preview. */
function snippet(text: string, terms: string[]): string {
	const lines = text.split('\n')
	const at = terms.length ? lines.findIndex((l) => terms.some((t) => l.toLowerCase().includes(t))) : 0
	return lines.slice(Math.max(0, at - 1), Math.max(0, at - 1) + 4).join('\n')
}

/** A result row: a page, or a heading in it (its address with the heading's anchor). */
function itemOf(page: SearchPage, go: (href: string) => void, terms: string[], heading?: { text: string; id: string }): Item {
	const href = heading ? `${page.href}#${heading.id}` : page.href
	let body: string | undefined
	return {
		id: heading ? `doc:${page.id}#${heading.id}` : `doc:${page.id}`,
		label: heading ? heading.text : page.title,
		group: heading ? page.title : page.section,
		icon: heading ? 'lucide:hash' : 'lucide:file-text',
		hint: heading ? undefined : page.section,
		run: () => go(href),
		// link-ok: the docs' own page addresses, from search.json
		alt: { label: 'Open in new tab', run: () => void window.open(href, '_blank', 'noopener') },
		preview: {
			title: heading ? `${page.title} › ${heading.text}` : page.title,
			where: page.section,
			icon: 'lucide:file-text',
			text: page.summary,
			// Made when it's shown: a search finds many rows, and one is previewed at a time.
			get body() {
				return (body ??= snippet(page.text, heading ? words(heading.text) : terms))
			},
		},
	}
}

/** Every page, as the palette lists them before anything is typed. */
export const pageItems = (pages: SearchPage[], go: (href: string) => void): Item[] => pages.map((p) => itemOf(p, go, []))

/**
 * Pages and headings that hold every word typed, best first: a title match, then a heading's, then
 * the summary's, then the text's.
 */
export function searchDocs(pages: SearchPage[], query: string, go: (href: string) => void): Item[] {
	const terms = words(query)
	if (!terms.length) return pageItems(pages, go)
	const all = (s: string) => terms.every((t) => s.includes(t))
	const scored: { score: number; item: Item }[] = []
	pages.forEach((page, order) => {
		const l = lower(page)
		const inTitle = all(l.title)
		const inPage = inTitle || all(l.whole)
		if (inPage) scored.push({ score: (inTitle ? 0 : all(l.summary) ? 2 : 3) * 1000 + order, item: itemOf(page, go, terms) })
		for (const [i, h] of page.headings.entries()) if (all(l.headings[i])) scored.push({ score: 1000 + order, item: itemOf(page, go, terms, h) })
	})
	return scored.sort((a, b) => a.score - b.score).map((s) => s.item)
}
