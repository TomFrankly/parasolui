/**
 * The scrollbar's room on a scroller's end side, in pixels. With `scrollbar-gutter: stable both-edges`
 * (PageShell's scroll, a centered page) the room between the scroller's border and its content is
 * split equally between the two sides, so only half of it is the scrollbar's; otherwise it all is.
 * For laying something over the scroller that stops short of its scrollbar (a contents rail, a fade).
 */
export function endGutter(el: HTMLElement): number {
	const style = getComputedStyle(el)
	const room = el.offsetWidth - el.clientWidth - (parseFloat(style.borderLeftWidth) || 0) - (parseFloat(style.borderRightWidth) || 0)
	return Math.max(0, /both-edges/.test(style.scrollbarGutter ?? '') ? room / 2 : room)
}
