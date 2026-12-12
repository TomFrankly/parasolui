/**
 * Docs search for the site's command bar: the docs' `search.json` (their build makes it, beside the
 * docs' pages), fetched the first time it's asked for and searched in the page with no server. Each
 * result carries its whole preview, so the arrow keys move through results with nothing to load. The
 * docs' own palette uses the same code (apps/docs/src/search.ts); both move into the site parts
 * package once there is one.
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

/** The lines of a page's text around the first of `terms`, for the preview. */
function snippet(text: string, terms: string[]): string {
	const lines = text.split('\n')
	const at = terms.length ? lines.findIndex((l) => terms.some((t) => l.toLowerCase().includes(t))) : 0
	return lines.slice(Math.max(0, at - 1), Math.max(0, at - 1) + 4).join('\n')
}

/** A result row: a page, or a heading in it (its address with the heading's anchor). */
function itemOf(page: SearchPage, go: (href: string) => void, terms: string[], heading?: { text: string; id: string }): Item {
	const href = heading ? `${page.href}#${heading.id}` : page.href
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
			body: snippet(page.text, heading ? words(heading.text) : terms),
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
	const all = (s: string) => terms.every((t) => s.toLowerCase().includes(t))
	const scored: { score: number; item: Item }[] = []
	pages.forEach((page, order) => {
		const inTitle = all(page.title)
		const inPage = inTitle || all(`${page.title} ${page.summary} ${page.text}`)
		if (inPage) scored.push({ score: (inTitle ? 0 : all(page.summary) ? 2 : 3) * 1000 + order, item: itemOf(page, go, terms) })
		for (const h of page.headings) if (all(h.text)) scored.push({ score: 1000 + order, item: itemOf(page, go, terms, h) })
	})
	return scored.sort((a, b) => a.score - b.score).map((s) => s.item)
}
