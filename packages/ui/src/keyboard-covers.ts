/**
 * How much of the window a browser's on-screen keyboard covers, from the bottom, in px. It lies over
 * the page, which keeps its size, and only the visual viewport says so. 0 while the page is zoomed in.
 * (A native shell reports its own keyboard: keyboard-inset.svelte.ts.)
 */
export function keyboardCovers(): number {
	const vv = window.visualViewport
	return vv && vv.scale === 1 ? Math.round(Math.max(0, window.innerHeight - vv.height - vv.offsetTop)) : 0
}

/** Calls `fit` now and each time that may have changed, until the returned undo. */
export function watchKeyboardCovers(fit: () => void): () => void {
	const vv = window.visualViewport
	fit()
	vv?.addEventListener('resize', fit)
	vv?.addEventListener('scroll', fit)
	return () => {
		vv?.removeEventListener('resize', fit)
		vv?.removeEventListener('scroll', fit)
	}
}
