/**
 * The drag gesture: a press that becomes a drag once it moves a few pixels (else it's a click),
 * scrolling a container when the drag nears its edge, and where a drop lands among siblings.
 */

export type DragOptions = {
	/** How far (px) the pointer must move before the press is a drag. 0 drags at once. Default 4. */
	slop?: number
	/** Once, when the press becomes a drag (lift the ghost here). */
	start?: () => void
	/** On every move once dragging, and again each frame the scroller auto-scrolls. */
	move: (ev: PointerEvent) => void
	/**
	 * On release, cancel or the window losing focus, with whether the press became a drag. Esc
	 * during a drag ends it with `cancelled`: take the ghost and line away and put back anything
	 * `move` changed, but don't drop.
	 */
	end: (dragged: boolean, ev: PointerEvent, cancelled: boolean) => void
	/** Scrolled while the drag is held near one of its edges. */
	scroller?: HTMLElement | null
}

/**
 * Follow a press from its `pointerdown`: calls `move` once the pointer has moved past `slop` px,
 * then on every move; calls `end` with whether it dragged, so a press that never moved can still
 * be the click. While dragging near an edge of `scroller` it scrolls it. A drag that ends over a
 * button doesn't also click it. Esc cancels a drag (`end` gets `cancelled`), and doesn't reach
 * anything else (a popover the drag is in stays open).
 */
export function dragFrom(e: PointerEvent, opts: DragOptions) {
	const slop = opts.slop ?? 4
	const x0 = e.clientX
	const y0 = e.clientY
	let dragging = slop === 0
	if (dragging) opts.start?.()
	let last = e
	let raf = 0
	const auto = () => {
		const s = opts.scroller
		if (s && dragging) {
			const r = s.getBoundingClientRect()
			const edge = 36
			// Across, the zone is wider (a quarter of the scroller, up to 80px) and the speed grows
			// toward the edge: a card dragged toward a side pane brings the columns behind it into view
			// before the pointer reaches the pane, and keeps going while it's over it.
			const edgeX = Math.min(80, r.width / 4)
			const dy = last.clientY < r.top + edge + 34 ? -1 : last.clientY > r.bottom - edge ? 1 : 0
			const into = last.clientX < r.left + edgeX ? last.clientX - (r.left + edgeX) : last.clientX > r.right - edgeX ? last.clientX - (r.right - edgeX) : 0
			const dx = into && s.scrollWidth > s.clientWidth ? Math.sign(into) * Math.min(1, Math.abs(into) / edgeX) * 2 : 0
			if (dx || dy) {
				s.scrollBy(Math.round(dx * 14) || Math.sign(dx), dy * 14)
				opts.move(last)
			}
		}
		raf = requestAnimationFrame(auto)
	}
	raf = requestAnimationFrame(auto)
	const move = (ev: PointerEvent) => {
		last = ev
		if (!dragging && Math.hypot(ev.clientX - x0, ev.clientY - y0) < slop) return
		if (!dragging) {
			dragging = true
			opts.start?.()
		}
		opts.move(ev)
	}
	const stop = () => {
		cancelAnimationFrame(raf)
		window.removeEventListener('pointermove', move)
		window.removeEventListener('pointerup', up)
		window.removeEventListener('pointercancel', up)
		window.removeEventListener('blur', blur)
		window.removeEventListener('keydown', key, true)
	}
	const up = (ev: PointerEvent) => {
		stop()
		if (dragging) swallowClick()
		opts.end(dragging, ev, false)
	}
	const blur = () => up(last)
	const key = (ev: KeyboardEvent) => {
		if (ev.key !== 'Escape' || !dragging) return
		ev.preventDefault()
		ev.stopImmediatePropagation()
		stop()
		// The button is still down: its release mustn't click what it's over.
		window.addEventListener('pointerup', swallowClick, { once: true })
		opts.end(true, last, true)
	}
	window.addEventListener('pointermove', move)
	window.addEventListener('pointerup', up)
	window.addEventListener('pointercancel', up)
	window.addEventListener('blur', blur)
	window.addEventListener('keydown', key, true)
}

/** A drag that ends over a button mustn't also click it. */
function swallowClick() {
	const stop = (ev: Event) => {
		ev.stopPropagation()
		ev.preventDefault()
	}
	window.addEventListener('click', stop, { capture: true, once: true })
	setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0)
}

/** Where a drop lands among `els` along an axis: the index of the first whose middle is past the pointer (`els.length` after the last). */
export function dropIndex(els: HTMLElement[], at: number, axis: 'x' | 'y') {
	for (let i = 0; i < els.length; i++) {
		const r = els[i].getBoundingClientRect()
		const mid = axis === 'x' ? r.left + r.width / 2 : r.top + r.height / 2
		if (at < mid) return i
	}
	return els.length
}
