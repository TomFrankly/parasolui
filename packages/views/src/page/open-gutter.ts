/**
 * A page's scroll keeps its scroll bar's room while nothing scrolls (`scrollbar-gutter: stable`),
 * and this puts the same room on its start side (`--parasol-end-gutter`, on the page), so the column
 * sits in the middle. While everything on the page fits, that kept room is still a strip nothing can
 * draw in: a cover stops short of the pane's end edge with blank page beside it. So the scroll is
 * marked `data-gutter-open` while its content fits, and PageShell's CSS then keeps the same room as
 * padding, which the cover can bleed into. The column's width is the same both ways, so nothing
 * moves as a page starts to scroll.
 *
 *   <div class="dv-scroll" {@attach pageGutter}>
 *
 * Measuring in the middle of drawing a page lays the whole page out an extra time, so a page starts
 * with the room the last one had, and everything after is read as the browser reports a size, when
 * the layout is done and nothing has painted yet.
 *
 * Not in WebKit, which keeps no room for a bar until there is one. The scroll then changes width as
 * its bar comes, and WebKit works out what's a part of that width (the column's padding, in cqi) again
 * only once a layout: with the bar and this room in the same one, the column stays where it was in
 * between. There each has a layout of its own (`stepped`): the scroll is opened or closed, then its
 * room is measured.
 */
import { endGutter, gutterVariable } from '@parasolui/ui/scroll-area'

const VARIABLE = '--parasol-end-gutter'
/** An open scroll has given its room up, so its width says nothing: it's measured again once a resize has stopped. */
const SETTLED_MS = 200

/** The last page's scroll bar room, in px. */
let last: number | null = null
/** The browser keeps no room for a bar until there is one. Asked again when a page's room changes, as the system's bars can. */
let late: boolean | null = null

function keepsNone(): boolean {
	const probe = document.createElement('div')
	probe.style.cssText = 'position:absolute;top:0;visibility:hidden;width:99px;height:99px;overflow:auto;scrollbar-gutter:stable'
	document.body.append(probe)
	const kept = endGutter(probe)
	probe.style.overflow = 'scroll'
	const bar = endGutter(probe)
	probe.remove()
	return kept < bar
}

/** The scroll opened or closed, then its room measured, at every size: see above. The other way round leaves the column wrong. */
function stepped(el: HTMLElement, page: HTMLElement) {
	const set = () => el.toggleAttribute('data-gutter-open', el.scrollHeight <= el.clientHeight)
	const sizes = new ResizeObserver(set)
	const watch = () => {
		sizes.disconnect()
		sizes.observe(el)
		for (const child of el.children) sizes.observe(child)
	}
	watch()
	set()
	const children = new MutationObserver(watch)
	children.observe(el, { childList: true })
	// Its observer is made last, so it's told last.
	const off = gutterVariable(VARIABLE, page)(el)
	return () => {
		off()
		sizes.disconnect()
		children.disconnect()
	}
}

export function pageGutter(el: HTMLElement) {
	const page = el.closest<HTMLElement>('.dv-page') ?? el
	if ((late ??= keepsNone())) return stepped(el, page)
	const isOpen = () => el.hasAttribute('data-gutter-open')
	let set: number | null = null
	const put = (room: number) => {
		// `empty`'s own viewer has no scroll bar here: that's not what the next page starts with.
		if (!el.hasAttribute('data-empty') && room !== last) {
			if (last !== null) late = null
			last = room
		}
		if (room !== set) page.style.setProperty(VARIABLE, `${(set = room)}px`)
	}
	/** The room of an open scroll: its gutter is put back while it's measured. */
	const closedRoom = () => {
		el.style.setProperty('scrollbar-gutter', 'stable')
		const room = endGutter(el)
		el.style.removeProperty('scrollbar-gutter')
		return room
	}
	// (A page that isn't shown has no scroll bar to measure.)
	if (last !== null || el.clientHeight) put(last ?? endGutter(el))

	/** `empty`'s viewer was here: what's measured since is the first of a page. */
	let blank = false
	let zoom = devicePixelRatio
	let timer: ReturnType<typeof setTimeout> | undefined
	const fitting = () => el.scrollHeight <= el.clientHeight
	const sizes = new ResizeObserver((entries) => {
		if (!el.clientHeight) return
		const fits = fitting()
		const was = isOpen()
		const unsure = blank
		blank = el.hasAttribute('data-empty')
		const sized = entries.some((e) => e.target === el)
		// Read before anything here is changed, so nothing is laid out again. One that just started to
		// scroll has its bar by now.
		if (sized && !(was && fits)) put(endGutter(el))
		if (fits !== was) el.toggleAttribute('data-gutter-open', fits)
		if (sized) {
			clearTimeout(timer)
			if (was && fits) {
				if (unsure || zoom !== devicePixelRatio) put(closedRoom())
				// One that has grown since is about to be read above.
				else timer = setTimeout(() => el.clientHeight && isOpen() && fitting() && put(closedRoom()), SETTLED_MS)
			}
			zoom = devicePixelRatio
		}
	})
	const watch = () => {
		for (const child of el.children) sizes.observe(child)
	}
	sizes.observe(el)
	watch()
	// A cover or a tab's body added or taken away.
	const children = new MutationObserver((changes) => {
		for (const c of changes) for (const gone of c.removedNodes) if (gone instanceof Element) sizes.unobserve(gone)
		watch()
		// One taken away reports no size, and what's left may keep its own.
		sizes.unobserve(el)
		sizes.observe(el)
	})
	children.observe(el, { childList: true })
	return () => {
		clearTimeout(timer)
		sizes.disconnect()
		children.disconnect()
	}
}
