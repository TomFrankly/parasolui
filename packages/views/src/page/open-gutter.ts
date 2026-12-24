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
 */
import { endGutter } from '@parasolui/ui/scroll-area'

const VARIABLE = '--parasol-end-gutter'
/** An open scroll has given its room up, so its width says nothing: it's measured again once a resize has stopped. */
const SETTLED_MS = 200

/** The last page's scroll bar room, in px. */
let last: number | null = null

export function pageGutter(el: HTMLElement) {
	const page = el.closest<HTMLElement>('.dv-page') ?? el
	const isOpen = () => el.hasAttribute('data-gutter-open')
	let set: number | null = null
	const put = (room: number) => {
		// `empty`'s own viewer has no scroll bar here: that's not what the next page starts with.
		if (!el.hasAttribute('data-empty')) last = room
		if (room !== set) page.style.setProperty(VARIABLE, `${(set = room)}px`)
	}
	/** The room of an open scroll: its gutter is put back while it's measured. */
	const closedRoom = () => {
		el.style.setProperty('scrollbar-gutter', 'stable')
		const room = endGutter(el)
		el.style.removeProperty('scrollbar-gutter')
		return room
	}
	put(last ?? endGutter(el))

	let zoom = devicePixelRatio
	let timer: ReturnType<typeof setTimeout> | undefined
	const fitting = () => el.scrollHeight <= el.clientHeight
	const sizes = new ResizeObserver((entries) => {
		const fits = fitting()
		const was = isOpen()
		const sized = entries.some((e) => e.target === el)
		// Read before anything here is changed: laid out again in between, WebKit keeps the column's
		// padding (a part of this width) as it was. One that just started to scroll has its bar by
		// now, and in WebKit, which can keep no room without one, it's the first time it can be read.
		if (sized && !(was && fits)) put(endGutter(el))
		if (fits !== was) el.toggleAttribute('data-gutter-open', fits)
		if (sized) {
			clearTimeout(timer)
			if (was && fits) {
				if (zoom !== devicePixelRatio) put(closedRoom())
				// One that has grown since is about to be read above.
				else timer = setTimeout(() => isOpen() && fitting() && put(closedRoom()), SETTLED_MS)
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
