/** The layouts where the main area is a card (look.css): its own clip, corners, edge and shadow. */
const CARD_LAYOUTS = new Set(['float', 'inset', 'islands'])

/**
 * What slides when the Sidebar changes width. In a card layout the main area paints the card, so
 * sliding it would carry its clip, corners, edge and shadow across a pane held still at its far end
 * (a side peek): the card takes its new size at once and what's inside it slides instead.
 */
export function slidersOf(movers: HTMLElement[], root: HTMLElement = document.documentElement): HTMLElement[] {
	if (!CARD_LAYOUTS.has(root.dataset.parasolLayout ?? '')) return movers
	return movers.flatMap((m) => {
		if (!m.classList.contains('parasol-desktop-main')) return [m]
		return [...m.children].filter((c): c is HTMLElement => {
			if (!(c instanceof HTMLElement)) return false
			const position = getComputedStyle(c).position
			return position !== 'absolute' && position !== 'fixed'
		})
	})
}
