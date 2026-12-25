/**
 * Drops the caret a field leaves behind when it's taken off the page: a popup's search, a dialog's
 * name, a rename in place. Chromium keeps it where the field was, and every style or layout pass
 * then looks for the nearest text it could stand in. In a shell whose text can't be selected
 * (`user-select: none`) that goes over the whole page, each frame, until another field takes the
 * caret. Other browsers don't: WebKit drops the caret, Firefox keeps a field's own apart.
 *
 * Selected text stays, and so does a caret anything else placed.
 */

const NOT_TEXT = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file'])
const EDITABLE = '[contenteditable]:not([contenteditable="false"])'
const isField = (el: EventTarget | null): el is Element => el instanceof Element && (el.matches(`textarea, ${EDITABLE}`) || (el instanceof HTMLInputElement && !NOT_TEXT.has(el.type)))
const inEditable = (node: Node | null) => !!(node instanceof Element ? node : node?.parentElement)?.closest(EDITABLE)

export function installStrayCaret(doc: Document): () => void {
	if (!/Chrom(e|ium)\//.test(doc.defaultView?.navigator.userAgent ?? '')) return () => {}
	/** The last field to lose the focus, whose caret this is, everything it's in, and where it stands. */
	let field: Element | null = null
	let around: Node[] = []
	let place: Range | null = null
	/** Where the caret was dropped: Shift and a press still select from there. */
	let dropped: Range | null = null
	const watch = new MutationObserver(() => check())
	const stop = () => {
		watch.disconnect()
		doc.removeEventListener('selectionchange', onSelection)
		field = null
		around = []
		place = null
	}
	const follow = (el: Element) => {
		stop()
		field = el
		doc.addEventListener('selectionchange', onSelection)
		// Only what's directly in each: however the field goes, one of them loses a child.
		for (let up = el.parentNode; up; up = up.parentNode) {
			around.push(up)
			watch.observe(up, { childList: true })
		}
		if (!el.parentNode) return
		place = doc.createRange()
		place.setStartBefore(el)
		place.collapse(true)
	}
	const check = () => {
		if (!field) return
		if (field.isConnected) {
			if (field.parentNode !== around[0] || around.some((up, i) => i > 0 && around[i - 1]!.parentNode !== up)) follow(field)
			return
		}
		const editable = around.some(inEditable)
		const was = place
		stop()
		const selection = doc.getSelection()
		if (editable || !selection?.isCollapsed || inEditable(selection.anchorNode) || isField(doc.activeElement)) return
		selection.removeAllRanges()
		dropped = was
	}
	/** A press on some text, or an app, placed the caret: it isn't the field's any more. */
	const onSelection = () => {
		const at = doc.getSelection()?.anchorNode
		if (field?.isConnected && at && at !== field.parentNode && !field.contains(at)) stop()
	}
	const onFocusOut = (event: FocusEvent) => {
		if (!isField(event.target)) return
		follow(event.target)
		// Taken away while it had the focus, the field loses it on its way out.
		queueMicrotask(check)
	}
	const onFocusIn = (event: FocusEvent) => {
		if (!isField(event.target)) return
		stop()
		dropped = null
	}
	const onPress = (event: MouseEvent) => {
		if (!event.shiftKey || !dropped) return
		const selection = doc.getSelection()
		if (selection?.rangeCount === 0) selection.addRange(dropped)
	}
	doc.addEventListener('focusout', onFocusOut, true)
	doc.addEventListener('focusin', onFocusIn, true)
	doc.addEventListener('mousedown', onPress, true)
	return () => {
		stop()
		dropped = null
		doc.removeEventListener('focusout', onFocusOut, true)
		doc.removeEventListener('focusin', onFocusIn, true)
		doc.removeEventListener('mousedown', onPress, true)
	}
}
