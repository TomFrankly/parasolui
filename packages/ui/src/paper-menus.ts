import type { Attachment } from 'svelte/attachments'
import { anchorOf, type RoomAnchor } from './kitRoom'

/**
 * Paper mode's menus: a menu or popover opened from text on a paper sheet takes the
 * paper's look, in a dark theme too, when the sheet asks for it with
 * `data-parasol-paper-menus="paper"` (PageShell's `paperMenus`). Menus are drawn outside the sheet
 * (portalled to the shell's root), so they can't inherit its tokens: each one is marked
 * `data-parasol-paper-menu` with the sheet's `data-parasol-paper-tone`, and paper.css gives marked menus
 * the sheet's colour tokens. A menu opened from inside a marked menu (a submenu, the format bar's
 * colour panel) is marked too. Menus opened anywhere else keep the app's theme.
 */

/** Where a menu opened from takes the paper look: a sheet that asks for it, or a menu already marked. */
export const PAPER_MENU_SCOPE = '[data-parasol-paper-sheet][data-parasol-paper-menus="paper"], [data-parasol-paper-menu]'

/** The sheet (or marked menu) whose look a menu opened from `el` takes, or null for the app's look. */
export function paperScopeOf(el: Element | null | undefined): HTMLElement | null {
	return el?.closest<HTMLElement>(PAPER_MENU_SCOPE) ?? null
}

/** The element under a virtual anchor's middle (a menu opened at the pointer), leaving out `node` itself. */
function elementUnder(anchor: { getBoundingClientRect(): DOMRect }, node: HTMLElement): Element | null {
	const doc = node.ownerDocument
	if (typeof doc.elementsFromPoint !== 'function') return null
	const r = anchor.getBoundingClientRect()
	const x = r.left + r.width / 2
	const y = r.top + r.height / 2
	return doc.elementsFromPoint(x, y).find((el) => !node.contains(el)) ?? null
}

/**
 * Marks `node` (a menu) with the paper look when `from` (what it opened from) is on a sheet that
 * asks for it. Gives back the undo.
 */
export function markPaperMenu(node: HTMLElement, from: Element | null | undefined): () => void {
	const scope = paperScopeOf(from)
	if (!scope || scope === node) return () => {}
	node.setAttribute('data-parasol-paper-menu', '')
	const tone = scope.getAttribute('data-parasol-paper-tone')
	if (tone) node.setAttribute('data-parasol-paper-tone', tone)
	else node.removeAttribute('data-parasol-paper-tone')
	return () => {
		node.removeAttribute('data-parasol-paper-menu')
		node.removeAttribute('data-parasol-paper-tone')
	}
}

/**
 * The kit's floating content (dropdown and context menus, submenus, popovers, selects) attaches
 * this: it finds what the content opened from (its `customAnchor`, the element under a point
 * anchor, else the trigger) and marks the content when that is on a paper sheet asking for paper
 * menus. Content with no such opener is left alone.
 */
export function paperMenu(anchor: () => RoomAnchor | string | null | undefined = () => null): Attachment<HTMLElement> {
	return (node) => {
		const a = anchor()
		const from =
			typeof a === 'string' ? node.ownerDocument.querySelector(a)
			: a instanceof Element ? a
			: a ? elementUnder(a, node)
			: anchorOf(node)
		return markPaperMenu(node, from)
	}
}
