/**
 * A row opening as a page grows out of its row, and the page shrinks back into the row when it
 * closes (flourish 5, `view-transition`): the open and close run through @parasolui/ui's `swapLayout`,
 * with the row and the page (the full page, the center peek or the modal) named as one part, so
 * the view transition carries the one box into the other and crossfades the rest.
 *
 *   vm.swapOpen = openMorph(vm, () => document.querySelector('[data-dv-page="…"]'), { when: (as) => as !== 'side' })
 *
 * The page surfaces carry `data-dv-page` (ViewHost's and an app's own composition, as the
 * task board's WorkView, @parasolui/tasks). Its CSS comes with it.
 *
 * - Only from a row on screen: a row scrolled away, a side peek (the pane slides in on its own)
 *   or the flourish off, and the change just happens.
 * - A part is named only while it is in the swap (`MORPH_ATTR`, and the name only applies under
 *   `SWAP_CLASS`), so two views never clash.
 * - `ready`: what the page needs before it's drawn (ViewHost's: the page's editor, loaded on first
 *   use), waited for at most READY_WAIT before the page grows in.
 * - Reduced motion: swapLayout's crossfade. No view transitions (older engines, jsdom): the open
 *   or close happens at once, as before.
 */
import { tick } from 'svelte'
import { flag } from '@parasolui/ui/flourish/flag.svelte'
import { SWAP_CLASS, swapLayout } from '@parasolui/ui/motion/swap'
import type { OpenAs, ViewModel } from '../view-model.svelte'

/** Marks the one part (the row, then the page) the swap carries; the CSS below names it. */
export const MORPH_ATTR = 'data-dv-morph'

// The marked part is named only during a swap. A dialog page doesn't also zoom in on its own
// meanwhile (the swap carries it); one closing keeps its exit until the swap has its picture
// (a dialog closed with Esc starts closing before the swap does), then hides (`LEAVING_ATTR`).
const LEAVING_ATTR = 'data-dv-morph-leaving'
const STYLES = `
:root.${SWAP_CLASS} [${MORPH_ATTR}] { view-transition-name: dv-open-row; }
:root.${SWAP_CLASS} [data-dv-page][data-slot='dialog-content'][data-state='open'] { animation: none; }
:root.${SWAP_CLASS} [${LEAVING_ATTR}] { visibility: hidden; }
`
const styled = new WeakSet<Document>()
function adoptStyles(doc: Document) {
	const view = doc.defaultView
	if (styled.has(doc) || !view || !('adoptedStyleSheets' in doc)) return
	const sheet = new view.CSSStyleSheet()
	sheet.replaceSync(STYLES)
	doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
	styled.add(doc)
}

/** How long an opening waits for the page's code before it grows in anyway (ms). */
const READY_WAIT = 300

function onScreen(el: Element | null | undefined): el is HTMLElement {
	if (!(el instanceof HTMLElement) || !el.isConnected) return false
	const r = el.getBoundingClientRect()
	const view = el.ownerDocument.defaultView
	if (!view || r.width === 0 || r.height === 0) return false
	return r.bottom > 0 && r.right > 0 && r.top < view.innerHeight && r.left < view.innerWidth
}

/** Where a box is, as one number for swapLayout's distance (its centre and size, in layout px). */
function spot(el: Element | null | undefined): number {
	if (!el) return 0
	const r = el.getBoundingClientRect()
	return Math.abs(r.left + r.width / 2) + Math.abs(r.top + r.height / 2) + r.width / 2 + r.height / 2
}

export function openMorph(
	vm: ViewModel,
	page: () => Element | null | undefined,
	{ when = () => true, ready }: { when?: (as: OpenAs) => boolean; ready?: (as: OpenAs) => Promise<unknown> | undefined } = {},
): NonNullable<ViewModel['swapOpen']> {
	return (update, id, as, opening) => {
		const rowEl = () => vm.root?.querySelector(`[data-row-id="${CSS.escape(id)}"]`)
		const from = opening ? rowEl() : page()
		if (!flag('view-transition') || !when(as) || !onScreen(from) || !from) return update()
		const doc = from.ownerDocument
		adoptStyles(doc)
		let named: Element | null | undefined = from
		from.setAttribute(MORPH_ATTR, '')
		void swapLayout(
			async () => {
				// The old picture is taken: the page that closes goes now, so only the swap shows it.
				named?.removeAttribute(MORPH_ATTR)
				if (!opening) from.setAttribute(LEAVING_ATTR, '')
				// What the page draws with that loads on first use (its editor), so it grows in whole:
				// waited for a moment at most, else the page grows in without it.
				const wait = opening ? ready?.(as) : undefined
				if (wait) await Promise.race([wait.catch(() => {}), new Promise((r) => setTimeout(r, READY_WAIT))])
				update()
				await tick()
				// A dialog draws its page a moment after it opens (its portal): wait a few turns for it.
				const find = () => (opening ? page() : rowEl())
				for (let i = 0; i < 3 && !find(); i++) await new Promise((r) => setTimeout(r))
				const to = find()
				named = onScreen(to) ? to : null
				named?.setAttribute(MORPH_ATTR, '')
			},
			{
				doc,
				distance: () => spot(named),
				onfinish: () => {
					named?.removeAttribute(MORPH_ATTR)
					from.removeAttribute(MORPH_ATTR)
					from.removeAttribute(LEAVING_ATTR)
				},
			},
		)
	}
}
