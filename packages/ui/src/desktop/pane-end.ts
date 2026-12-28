/**
 * A pane's end inset is wider than its start only while a scrollbar takes the room (design rule 37).
 * `paneEnd` goes on a pane's scroller and marks its pane `data-pane-end="even"` while everything
 * fits and `"bar"` while it scrolls. The kit's CSS sets `--parasol-gutter-end`, and the edges made
 * from it, by that mark, so a list's rows and the bars over them move together and stay in line.
 *
 *   <div class="rows parasol-scroll-inset" {@attach paneEnd()}>…</div>
 *   .rows { padding-inline-end: calc(var(--parasol-list-edge-end) - var(--parasol-scrollbar-gutter)); scrollbar-gutter: stable }
 *   .rows:global([data-pane-end='even']) { padding-inline-end: var(--parasol-list-edge-end); scrollbar-gutter: auto }
 *
 * The pane is the scroller's column: the outermost element round it that's as wide as it is, inside
 * any other scroller and the shell's main area. The scroller carries the mark too.
 *
 * It settles: the wider end only makes content taller, so a list that scrolls without it still
 * scrolls with it.
 */
import { watchScroll } from './scrollStop'

type End = 'even' | 'bar'

/** Each pane's scrollers, and whether each scrolls: the end is even only while none of them does. */
const panes = new WeakMap<Element, Map<HTMLElement, boolean>>()

/** The column `el` scrolls in. */
export function paneOf(el: HTMLElement): HTMLElement {
	let pane = el
	const width = el.offsetWidth
	while (!pane.matches('.parasol-desktop-main')) {
		const up = pane.parentElement
		if (!up || up === document.body || Math.abs(up.offsetWidth - width) > 2) break
		if (/auto|scroll/.test(getComputedStyle(up).overflowY)) break
		pane = up
	}
	return pane
}

function mark(pane: HTMLElement): void {
	const all = panes.get(pane)
	if (!all?.size) return void pane.removeAttribute('data-pane-end')
	const end: End = [...all.values()].some(Boolean) ? 'bar' : 'even'
	for (const el of [pane, ...all.keys()]) if (el.getAttribute('data-pane-end') !== end) el.setAttribute('data-pane-end', end)
}

export function paneEnd() {
	return (el: HTMLElement) => {
		let pane: HTMLElement | null = null
		let was: boolean | null = null
		const leave = () => {
			if (!pane) return
			panes.get(pane)?.delete(el)
			el.removeAttribute('data-pane-end')
			mark(pane)
			pane = null
		}
		const stop = watchScroll(
			el,
			() => {
				// Not shown: it says nothing about its pane.
				if (!el.clientHeight || !el.clientWidth) return
				const scrolls = el.scrollHeight > el.clientHeight + 1
				if (scrolls === was) return
				was = scrolls
				if (!pane?.contains(el)) {
					leave()
					pane = paneOf(el)
					if (!panes.has(pane)) panes.set(pane, new Map())
				}
				panes.get(pane)!.set(el, scrolls)
				mark(pane)
			},
			false,
		)
		return () => {
			stop()
			leave()
		}
	}
}
