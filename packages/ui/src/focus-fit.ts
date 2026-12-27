// Focus fit: the focus ring is never cut off (design rule 24).
//
// The ring is an outline 1px outside the element (app.css). An ancestor with overflow other
// than visible (a scroller, a clipped card, a header that hides overflowing text) cuts off the
// part of the ring that sits outside its padding box, so a control flush with that edge showed
// a ring with one or more sides missing (the file property's Add file, a formula checkbox's
// flask, the formula dialog's tools, the editor header's bug button, the Capturing dialog's
// options). On every focus this measures the element against each ancestor that clips it and,
// when the ring would not fit, sets `data-focus-fit` until it loses focus; app.css then
// draws that ring inside (offset -2px), where nothing can cut it.
//
// Layout is often not settled when focus lands: a dialog springs in (scaled, translated) and its
// options sit in a section that grows from zero height, so the first measure saw an element
// outside its clip and fitted nothing; the ring then showed cut off until the next key. So after
// each focus the fit is measured again every frame while an animation or transition is still running
// on the element, inside it, or on an ancestor up to the outermost one that clips it (capped at
// 1.5 s), and on resize.
//
// Focus that shows no ring (`:focus-visible` is false: a click, a menu the pointer opened) is never
// measured. When a key then turns its ring on, it is measured before that ring is painted.
//
// One listener per document. DesktopShell installs it, so an app on the kit has it from the start.
import { glidesIn } from './focus-glide'
import { installStrayCaret } from './stray-caret'

export const FOCUS_FIT_ATTR = 'data-focus-fit'

type Box = { left: number; top: number; right: number; bottom: number }

/** The element that draws the ring for a focused element: a `.parasol-focus-within` wrapper
 * (an editor whose field takes focus) or the element itself. */
export function ringElement(focused: Element): HTMLElement | null {
	const wrapper = focused.closest('.parasol-focus-within')
	if (wrapper instanceof HTMLElement) return wrapper
	return focused instanceof HTMLElement ? focused : null
}

/** How far the ring reaches outside the element, in layout pixels (0 when it is inside). */
export function ringReach(style: CSSStyleDeclaration): number {
	if (style.outlineStyle === 'none') return 0
	const width = parseFloat(style.outlineWidth) || 0
	if (!width) return 0
	return Math.max(0, width + (parseFloat(style.outlineOffset) || 0))
}

const clips = (s: CSSStyleDeclaration) => s.overflowX !== 'visible' || s.overflowY !== 'visible'
const positioned = (s: CSSStyleDeclaration) => !!s.position && s.position !== 'static'
const containsFixed = (s: CSSStyleDeclaration) =>
	(s.transform && s.transform !== 'none') ||
	(s.filter && s.filter !== 'none') ||
	(s.perspective && s.perspective !== 'none') ||
	/paint|layout|strict|content/.test(s.contain || '')

/**
 * The clipping ancestors of `el` that would cut its ring off, given that the ring reaches
 * `reach` layout px outside it. An ancestor counts only if it clips `el` at all (an absolute or
 * fixed element escapes the ancestors below its containing block) and `el` itself is inside it
 * on the side the ring crosses (a row half scrolled out of view is a scrolling matter, not a
 * ring that does not fit). Rects are screen pixels; `reach` is scaled by the element's own
 * screen-to-layout ratio, so this holds at every popup scale.
 */
export function clippingAncestors(el: HTMLElement, reach: number, view?: Window | null): HTMLElement[] {
	return clipsAround(el, reach, view).cutting
}

/**
 * `clippingAncestors`, and the `outermost` ancestor that clips `el` whether or not it cuts the ring
 * now: only what moves inside it can change the fit. Null when nothing clips `el`, or there is no ring.
 */
function clipsAround(el: HTMLElement, reach: number, view?: Window | null): { cutting: HTMLElement[]; outermost: HTMLElement | null } {
	const win = view ?? el.ownerDocument.defaultView
	if (!win || reach <= 0) return { cutting: [], outermost: null }
	const rect = el.getBoundingClientRect()
	// Nothing to cut yet (a popup growing from nothing), but its clipping ancestors still count.
	const empty = !rect.width || !rect.height
	const scale = el.offsetWidth ? rect.width / el.offsetWidth : 1
	const r = reach * scale
	const cutting: HTMLElement[] = []
	let outermost: HTMLElement | null = null
	// What an ancestor must be to clip us: any, a positioned one (we're absolute), or one that
	// contains fixed descendants (we're fixed).
	let need: 'any' | 'positioned' | 'fixed' = 'any'
	let pos = win.getComputedStyle(el).position
	if (pos === 'absolute') need = 'positioned'
	else if (pos === 'fixed') need = 'fixed'
	for (let node = el.parentElement; node; node = node.parentElement) {
		const s = win.getComputedStyle(node)
		const isCb = need === 'any' || (need === 'positioned' ? positioned(s) || containsFixed(s) : containsFixed(s))
		if (!isCb) continue
		if (clips(s) && node !== el.ownerDocument.documentElement && node !== el.ownerDocument.body) {
			outermost = node
			const a = node.getBoundingClientRect()
			const k = node.offsetWidth ? a.width / node.offsetWidth : scale
			const box: Box = {
				left: a.left + node.clientLeft * k,
				top: a.top + node.clientTop * k,
				right: a.left + (node.clientLeft + node.clientWidth) * k,
				bottom: a.top + (node.clientTop + node.clientHeight) * k,
			}
			if (!empty && cuts(rect, box, r)) cutting.push(node)
		}
		// From here the ancestor chain follows this node's own containing block.
		pos = s.position
		need = pos === 'absolute' ? 'positioned' : pos === 'fixed' ? 'fixed' : 'any'
	}
	return { cutting, outermost }
}

/** True when the ring (rect grown by r) crosses a side of `box` that the element itself is inside. */
export function cuts(rect: Box, box: Box, r: number): boolean {
	const slack = 0.5
	if (!(rect.left < box.right && box.left < rect.right && rect.top < box.bottom && box.top < rect.bottom)) return false
	return (
		(rect.left >= box.left - slack && rect.left - r < box.left - slack) ||
		(rect.top >= box.top - slack && rect.top - r < box.top - slack) ||
		(rect.right <= box.right + slack && rect.right + r > box.right + slack) ||
		(rect.bottom <= box.bottom + slack && rect.bottom + r > box.bottom + slack)
	)
}

/** Measure the ring of `focused` and mark it to draw inside when a clipping ancestor would cut it. */
export function fitFocusRing(focused: Element): HTMLElement | null {
	return fitRing(focused).marked
}

/** `fitFocusRing`, with whether a ring shows and the outermost ancestor that clips it (see `clipsAround`). */
function fitRing(focused: Element): { marked: HTMLElement | null; ring: boolean; outermost: HTMLElement | null } {
	const el = ringElement(focused)
	const win = el?.ownerDocument.defaultView
	if (!el || !win) return { marked: null, ring: false, outermost: null }
	// Measure the ring as it is without the mark. A control with `transition: all` would
	// otherwise ease its outline-offset back from the mark's -2px on a later measure and read as
	// a ring that fits, and ease again when the mark returned. So no transitions while measuring
	// and marking, and the style is flushed before they come back. Only where its transitions
	// reach the outline: `transition: none` cancels every running transition, so a menu or
	// popover that takes focus as it opens (.parasol-pop, transitions on opacity and scale) would
	// otherwise jump to open instead of growing in.
	const still = easesRing(win.getComputedStyle(el))
	const prior = el.style.transition
	if (still) el.style.transition = 'none'
	try {
		el.removeAttribute(FOCUS_FIT_ATTR)
		const reach = ringReach(win.getComputedStyle(el))
		const { cutting, outermost } = clipsAround(el, reach, win)
		if (cutting.length) el.setAttribute(FOCUS_FIT_ATTR, '')
		return { marked: cutting.length ? el : null, ring: reach > 0, outermost }
	} finally {
		if (still) {
			void win.getComputedStyle(el).outlineOffset
			el.style.transition = prior
		}
	}
}

/** True when `style`'s transitions would ease the ring (all, outline or outline-offset, over more than 0s). */
export function easesRing(style: Pick<CSSStyleDeclaration, 'transitionProperty' | 'transitionDuration'>): boolean {
	const props = (style.transitionProperty || '').split(',').map((p) => p.trim())
	const durations = (style.transitionDuration || '0s').split(',').map((d) => parseFloat(d) || 0)
	return props.some((p, i) => /^(all|outline|outline-offset)$/.test(p) && (durations[i % durations.length] ?? 0) > 0)
}

/** How long after a focus the fit keeps re-measuring, at most. */
const SETTLE_MAX_MS = 1500

/**
 * True while a finite animation or transition runs on `el`, inside it, or on an ancestor up to and
 * including `outermost`, the last one that clips it. Only these are asked: the rest of the page may
 * be animating too, and can't change how the ring fits.
 */
export function layoutIsMoving(el: Element, outermost: Element | null): boolean {
	if (!outermost || typeof el.getAnimations !== 'function') return false
	const moving = (a: Animation) => (a.playState === 'running' || a.pending) && Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)
	if (el.getAnimations({ subtree: true }).some(moving)) return true
	for (let node = el.parentElement; node; node = node.parentElement) {
		if (node.getAnimations().some(moving)) return true
		if (node === outermost) break
	}
	return false
}

/** Set on the document element: 'keyboard' after a Tab, 'pointer' after a mouse, pen or touch press. */
export const FOCUS_SOURCE_ATTR = 'data-focus-source'

/** Keys that move focus or act on it (not typing): after one, the keyboard is driving (design rule 87). */
const MOVE_KEYS = new Set(['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', ' ', 'Escape', 'F6', 'F10', 'ContextMenu'])
/** Rows a menu or list focuses under the pointer. */
const POINTER_ROWS = '[role^="menuitem"], [role="option"]'
const isTextField = (t: EventTarget | null) =>
	t instanceof Element && (t.matches('textarea, [contenteditable]:not([contenteditable="false"])') || (t instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file'].includes(t.type)))

// A text field matches :focus-visible however it was focused (a click included), so a ring on a
// field's wrapper showed whenever it had the caret. The ring on a field wrapper (`.parasol-focus-within`,
// app.css) shows only while this says the keyboard moved focus, and goes again at the next
// pointer press. Typing does not count: only Tab does, so typing after a click stays ringless.
// `keyed` hears each moving key that leaves the keyboard driving, once the source says so: `turned` when
// the pointer was driving (or nothing yet) before it, `settled` when the key has been dispatched, so
// what it focused has focus already.
function installFocusSource(doc: Document, keyed: (key: { turned: boolean; settled: boolean }) => void): () => void {
	const root = doc.documentElement
	const set = (source: 'keyboard' | 'pointer') => {
		if (root.getAttribute(FOCUS_SOURCE_ATTR) !== source) root.setAttribute(FOCUS_SOURCE_ATTR, source)
	}
	const keyboard = (settled: boolean) => {
		const turned = root.getAttribute(FOCUS_SOURCE_ATTR) !== 'keyboard'
		set('keyboard')
		keyed({ turned, settled })
	}
	const win = doc.defaultView
	// A key an app shortcut takes acts on no focused control, so the pointer still drives: Space
	// plays after a click on a button and the button shows no ring (design rule 87). A shortcut in
	// the window's capture phase (actions.ts handleKeyFirst) has taken it before this hears it; one
	// in the bubble phase takes it after, so the source goes back once the key has been dispatched.
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return
		if (event.key === 'Tab') return keyboard(false)
		if (!MOVE_KEYS.has(event.key) || isTextField(event.target)) return
		if (root.getAttribute(FOCUS_SOURCE_ATTR) !== 'pointer' || !win) return keyboard(false)
		// After a press, wait for the end of the key's dispatch: a menu, a list and a toolbar take every
		// arrow, and changing the source and back restyled every control on the page twice per key.
		held?.done()
		const timer = win.setTimeout(() => done(), 0)
		const frame = win.requestAnimationFrame(() => done())
		const drop = () => {
			held = null
			win.removeEventListener('keydown', heard)
			win.clearTimeout(timer)
			win.cancelAnimationFrame(frame)
		}
		const done = () => {
			drop()
			if (event.defaultPrevented) set('pointer')
			else keyboard(true)
		}
		const heard = (e: Event) => {
			if (e === event) done()
		}
		held = { done, drop }
		// The window's bubble phase comes last; the timeout, and the next frame before it paints,
		// cover a key whose propagation stopped.
		win.addEventListener('keydown', heard)
	}
	/** The key being dispatched, whose source isn't settled. */
	let held: { done: () => void; drop: () => void } | null = null
	// A gliding ring starts from the ring drawn now, so the source changes first; a menu row never glides.
	const onFocusIn = (event: FocusEvent) => {
		if (!held || !(event.target instanceof Element)) return
		if (glidesIn(doc) && !event.target.matches(POINTER_ROWS)) set('keyboard')
	}
	const onPointerDown = () => {
		held?.drop()
		set('pointer')
	}
	// A menu row or option the pointer rests on takes the focus (the menu moves it there), which
	// Chrome counts as :focus-visible after a key: the pointer is driving now (design rule 87).
	const onPointerMove = (event: PointerEvent) => {
		if (root.getAttribute(FOCUS_SOURCE_ATTR) === 'pointer' || event.pointerType === 'touch') return
		if ((event.target as Element | null)?.closest?.(POINTER_ROWS)) set('pointer')
	}
	doc.addEventListener('keydown', onKeyDown, true)
	doc.addEventListener('focusin', onFocusIn, true)
	doc.addEventListener('pointerdown', onPointerDown, true)
	doc.addEventListener('mousedown', onPointerDown, true)
	doc.addEventListener('pointermove', onPointerMove, true)
	return () => {
		held?.drop()
		doc.removeEventListener('keydown', onKeyDown, true)
		doc.removeEventListener('focusin', onFocusIn, true)
		doc.removeEventListener('pointerdown', onPointerDown, true)
		doc.removeEventListener('mousedown', onPointerDown, true)
		doc.removeEventListener('pointermove', onPointerMove, true)
		root.removeAttribute(FOCUS_SOURCE_ATTR)
	}
}

const installed = new WeakSet<Document>()

/** Fit every focus ring in `doc` from now on. Safe to call twice. Returns an uninstaller. */
export function installFocusFit(doc: Document = document): () => void {
	if (installed.has(doc)) return () => {}
	installed.add(doc)
	const removeFocusSource = installFocusSource(doc, ({ turned, settled }) => {
		const target = doc.activeElement
		if (!target || target === doc.body || target === ringed || !(turned || target === skipped)) return
		skipped = null
		// A key that may still move the focus waits for the next frame, before it paints: focus moving
		// away cancels it.
		if (settled) measure(target)
		settle(target)
	})
	const removeStrayCaret = installStrayCaret(doc)
	let marked: HTMLElement | null = null
	/** The focused element, once its ring has been measured as showing. */
	let ringed: Element | null = null
	/** The focused element, when it took focus with no ring and so wasn't measured. */
	let skipped: Element | null = null
	const clear = () => {
		marked?.removeAttribute(FOCUS_FIT_ATTR)
		marked = ringed = skipped = null
	}
	const win = doc.defaultView
	let frame = 0
	/** Fits the ring of `target`; returns the outermost ancestor that clips it. */
	const measure = (target: Element): HTMLElement | null => {
		try {
			const fit = fitRing(target)
			marked = fit.marked
			ringed = fit.ring ? target : null
			return fit.outermost
		} catch {
			marked = ringed = null
			return null
		}
	}
	/** Measure again each frame until the layout around the focused element has stopped moving. */
	const settle = (target: Element) => {
		if (!win) return
		win.cancelAnimationFrame(frame)
		const started = win.performance.now()
		const step = () => {
			frame = 0
			if (doc.activeElement !== target || !target.isConnected) return
			const outermost = measure(target)
			if (win.performance.now() - started < SETTLE_MAX_MS && layoutIsMoving(target, outermost)) frame = win.requestAnimationFrame(step)
		}
		frame = win.requestAnimationFrame(step)
	}
	const onResize = () => {
		const target = doc.activeElement
		if (target && target !== doc.body && target.matches(':focus-visible')) {
			measure(target)
			settle(target)
		}
	}
	const onFocusIn = (event: FocusEvent) => {
		clear()
		const target = event.target
		if (!(target instanceof Element)) return
		if (!target.matches(':focus-visible')) {
			skipped = target
			return
		}
		measure(target)
		settle(target)
	}
	const onFocusOut = (event: FocusEvent) => {
		if (frame) win?.cancelAnimationFrame(frame)
		frame = 0
		// Focus moving inside the same .parasol-focus-within wrapper keeps its mark; focusin re-measures.
		if (marked && event.relatedTarget instanceof Node && marked.contains(event.relatedTarget)) return
		clear()
	}
	doc.addEventListener('focusin', onFocusIn, true)
	doc.addEventListener('focusout', onFocusOut, true)
	win?.addEventListener('resize', onResize)
	return () => {
		clear()
		if (frame) win?.cancelAnimationFrame(frame)
		win?.removeEventListener('resize', onResize)
		doc.removeEventListener('focusin', onFocusIn, true)
		doc.removeEventListener('focusout', onFocusOut, true)
		removeFocusSource()
		removeStrayCaret()
		installed.delete(doc)
	}
}
