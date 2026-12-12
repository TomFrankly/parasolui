/**
 * The key presses meant for one demo on a page that holds more than the demo: focus is inside it, or
 * focus is nowhere (the body) and the last click landed in it. A demo hands only these to its
 * ActionRegistry (`handleKey`), so ⌘K and its letter shortcuts never fire while someone reads or
 * types on the page around it.
 *
 *   $effect(() => demoKeys(root, (e) => actions.handleKey(e)))
 *
 * The listener is the window's, in the bubble phase, so a part inside the demo that takes a key
 * itself (a list's J and K, an editor's ⌘K) has had it first and marked it handled.
 *
 * A click in one of the demo's own popups (a menu, a dialog, the palette: drawn at the end of the
 * page, outside the demo's box) neither arms nor disarms it; focus comes back to the demo when
 * they close.
 */
const POPUP = '[data-parasol-floating-layer], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-parasol-menu], [data-dialog-overlay]'

export function demoKeys(root: HTMLElement, handle: (e: KeyboardEvent) => void): () => void {
	let armed = false
	const nowhere = (t: EventTarget | null) => t === document.body || t === document.documentElement
	const follow = (t: EventTarget | null) => {
		if (root.contains(t as Node | null)) armed = true
		else if (!(t as Element | null)?.closest?.(POPUP)) armed = false
	}
	const down = (e: PointerEvent) => follow(e.target)
	const focus = (e: FocusEvent) => follow(e.target)
	const key = (e: KeyboardEvent) => {
		if (root.contains(e.target as Node | null) || (armed && nowhere(e.target))) handle(e)
	}
	addEventListener('pointerdown', down, true)
	addEventListener('focusin', focus, true)
	addEventListener('keydown', key)
	return () => {
		removeEventListener('pointerdown', down, true)
		removeEventListener('focusin', focus, true)
		removeEventListener('keydown', key)
	}
}
