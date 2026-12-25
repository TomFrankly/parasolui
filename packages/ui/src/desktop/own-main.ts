const MAIN = 'main, [role="main"]'
/** More than this many new nodes waiting (a page in the background draws no frame): the area is looked over instead of keeping them. */
const MANY = 1000

/**
 * Tells `said` whether `area` holds a main landmark of the app's own, now and, at the next frame,
 * after nodes come or go in it. Only what came is looked at: with no `<main>` to find, a look at the
 * whole area goes over everything on the page, at each frame of a list being scrolled.
 */
export function watchOwnMain(area: HTMLElement, said: (own: boolean) => void): () => void {
	let main = area.querySelector(MAIN)
	/** A `role` changed on something already here, which could be any of them. */
	let any = false
	let came: Element[] = []
	let frame = 0
	const check = () => {
		frame = 0
		const nodes = came
		came = []
		if (any || (main && !area.contains(main))) main = area.querySelector(MAIN)
		else if (!main)
			for (const el of nodes) {
				if (!area.contains(el)) continue
				main = el.matches(MAIN) ? el : el.querySelector(MAIN)
				if (main) break
			}
		any = false
		said(!!main)
	}
	const changed = new MutationObserver((records) => {
		for (const r of records) {
			if (r.type === 'attributes') {
				any = true
				continue
			}
			if (!main) for (const n of r.addedNodes) if (n.nodeType === Node.ELEMENT_NODE) came.push(n as Element)
			if (came.length > MANY) {
				any = true
				came = []
			}
			frame ||= requestAnimationFrame(check)
		}
	})
	said(!!main)
	changed.observe(area, { childList: true, subtree: true, attributes: true, attributeFilter: ['role'] })
	return () => {
		changed.disconnect()
		cancelAnimationFrame(frame)
	}
}
