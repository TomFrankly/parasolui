import type { Attachment } from 'svelte/attachments'

/**
 * Fade truncation (flourish 61): one line of text that doesn't fit fades out at its end instead of
 * ending in "…". An ellipsis on a clamp cuts at a word and leaves the rest of the line empty; the
 * fade uses all the room there is. The fade shows only while the text is cut off, so a title that
 * fits ends crisp. Pair it with `shellTooltip({ text, truncated: true })` for the full text on hover.
 *
 *     <span class="title" {@attach fadeTruncate()}>{title}</span>
 *
 * The element should be a block (or a flex child with `min-width: 0`); this makes it one line
 * (`white-space: nowrap`, `overflow: hidden`).
 */

/** How long the fade is, in px. */
export const FADE_TRUNCATE_PX = 24

/** The element's text is cut off: wider than its box (one line), or taller (a clamp). */
export const isTruncated = (el: Element) => el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5

/** The mask for an element, fading at its end edge (the left in right-to-left text). */
export function fadeMask(el: HTMLElement, px = FADE_TRUNCATE_PX) {
	const rtl = getComputedStyle(el).direction === 'rtl'
	return `linear-gradient(to ${rtl ? 'left' : 'right'}, var(--parasol-mask-opaque, #000) calc(100% - ${px}px), transparent)`
}

/** Fades each of `els` that is cut off, and clears the others: every box is read before any mask is drawn, so a list of titles is one layout, not one each. */
function fade(els: Iterable<HTMLElement>) {
	const drawn = [...els].map((el) => ({ el, mask: isTruncated(el) ? fadeMask(el, widths.get(el)) : '' }))
	for (const { el, mask } of drawn) {
		el.toggleAttribute('data-truncated', mask !== '')
		el.style.maskImage = mask
		el.style.setProperty('-webkit-mask-image', mask)
	}
}

/** Each fading element's fade width. */
const widths = new WeakMap<HTMLElement, number>()
/** One observer for every title, by the class that made it (a test swaps the class). */
const observers = new WeakMap<typeof ResizeObserver, ResizeObserver>()
function resizes(): ResizeObserver {
	let shared = observers.get(ResizeObserver)
	if (!shared) observers.set(ResizeObserver, (shared = new ResizeObserver((entries) => fade(new Set(entries.map((e) => e.target as HTMLElement).filter((el) => widths.has(el)))))))
	return shared
}

export function fadeTruncate(px = FADE_TRUNCATE_PX): Attachment<HTMLElement> {
	return (el) => {
		el.style.whiteSpace = 'nowrap'
		el.style.overflow = 'hidden'
		el.style.textOverflow = 'clip'
		widths.set(el, px)
		// Its box changes (a column narrows), or its text does (a rename). The size observer's first call
		// comes after layout and before the first paint: measuring here too laid the page out again for
		// every title as a list drew.
		const resized = typeof ResizeObserver === 'undefined' ? null : resizes()
		if (resized) resized.observe(el)
		else fade([el])
		const changed = new MutationObserver(() => fade([el]))
		changed.observe(el, { childList: true, characterData: true, subtree: true })
		return () => {
			widths.delete(el)
			resized?.unobserve(el)
			changed.disconnect()
			el.removeAttribute('data-truncated')
			el.style.maskImage = ''
			el.style.removeProperty('-webkit-mask-image')
		}
	}
}
