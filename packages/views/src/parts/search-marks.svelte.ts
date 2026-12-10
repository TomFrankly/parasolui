/**
 * The view's search marked in its rows (`::highlight(parasol-search-match)`), as Notion and most
 * apps mark it: wherever an item shows the searched text (a title, a text, a tag, a relation, a
 * number), in every layout.
 *
 *   <div {@attach searchMarks(() => vm.view.search)}>…</div>
 *
 * Marked with the CSS Custom Highlight API, so no cell's markup changes, and only in the items
 * drawn (`[data-row-id]`): what a search costs doesn't grow with the rows it matches. The marks
 * follow the items as they're drawn, scrolled in or changed. A browser without the API marks nothing.
 */
import type { Attachment } from 'svelte/attachments'

export const SEARCH_MATCH_HIGHLIGHT = 'parasol-search-match'
/** On an element inside an item whose text isn't the row's (a table row's number, the title's Open button): its text is never marked. */
export const SEARCH_SKIP_ATTR = 'data-search-skip'

type HighlightRegistry = { set(name: string, h: unknown): void; delete(name: string): void }
const registry = (): HighlightRegistry | undefined => (globalThis.CSS as unknown as { highlights?: HighlightRegistry } | undefined)?.highlights
const HighlightCtor = (): (new (...ranges: AbstractRange[]) => unknown) | undefined => (globalThis as unknown as { Highlight?: new (...ranges: AbstractRange[]) => unknown }).Highlight

/** Each view's marks: the page has one highlight of this name, so every view on it shares it. */
const marks = new Map<Element, AbstractRange[]>()
function publish() {
	const highlights = registry()
	const Ctor = HighlightCtor()
	if (!highlights || !Ctor) return
	const all = [...marks.values()].flat()
	if (all.length) highlights.set(SEARCH_MATCH_HIGHLIGHT, new Ctor(...all))
	else highlights.delete(SEARCH_MATCH_HIGHLIGHT)
}

/** Where `q` (lowercase) is in the text of `root`'s drawn items, any case. */
export function matchRanges(root: Element, q: string): AbstractRange[] {
	const out: AbstractRange[] = []
	if (!q) return out
	const doc = root.ownerDocument
	for (const item of root.querySelectorAll('[data-row-id]')) {
		// An item inside another is walked with it.
		const outer = item.parentElement?.closest('[data-row-id]')
		if (outer && root.contains(outer)) continue
		const walker = doc.createTreeWalker(item, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
			acceptNode: (n) => (n.nodeType !== Node.ELEMENT_NODE ? NodeFilter.FILTER_ACCEPT : (n as Element).hasAttribute(SEARCH_SKIP_ATTR) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP),
		})
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			const raw = node.nodeValue ?? ''
			if (raw.length < q.length) continue
			const text = raw.toLowerCase()
			// A letter whose lowercase is longer (İ) would put the marks off by one: that text goes unmarked.
			if (text.length !== raw.length) continue
			for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length)) {
				// A static range: the browser keeps a live one up to date on every change to the page, which made scrolling with a search several times slower.
				out.push(new StaticRange({ startContainer: node, startOffset: at, endContainer: node, endOffset: at + q.length }))
			}
		}
	}
	return out
}

/** Marks `search` in the element's drawn items while it's set, again whenever what's drawn changes. */
export function searchMarks(search: () => string): Attachment<HTMLElement> {
	return (el) => {
		let q = ''
		let frame = 0
		const mark = () => {
			frame = 0
			if (q) marks.set(el, matchRanges(el, q))
			else marks.delete(el)
			publish()
		}
		const soon = () => {
			if (!frame) frame = requestAnimationFrame(mark)
		}
		const watch = new MutationObserver(soon)
		$effect(() => {
			q = search().trim().toLowerCase()
			watch.disconnect()
			// Only while there's a search: a view without one watches nothing.
			if (q) watch.observe(el, { childList: true, subtree: true, characterData: true })
			soon()
		})
		return () => {
			watch.disconnect()
			if (frame) cancelAnimationFrame(frame)
			marks.delete(el)
			publish()
		}
	}
}
