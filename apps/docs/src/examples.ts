/**
 * The catalog's examples (apps/catalog/src/examples), the live part of a `::example[part:x]`: each
 * loads when a page shows it, as in the catalog, and mounts into its place in the page's HTML.
 */
import { mount, unmount } from 'svelte'
import { examples as loaders } from 'virtual:docs'

/** An example's loader, by its file (`apps/catalog/src/examples/part/button.svelte`): the docs plugin lists those the pages embed. */
export const exampleLoader = (file: string) => loaders[file]

/**
 * Mounts every example in `root`, each as it comes within a screen of the window, so a page with
 * many (Design rules has one per rule) loads only those you scroll to. The returned function
 * unmounts them.
 */
export function mountExamples(root: HTMLElement, examples: Record<string, { file: string }>): () => void {
	const mounted: Record<string, unknown>[] = []
	let gone = false
	const start = (place: HTMLElement) => {
		const label = place.dataset.example ?? ''
		const target = place.querySelector<HTMLElement>('[data-example-live]')
		const load = examples[label] && exampleLoader(examples[label].file)
		if (!target || !load) return
		load().then(
			(mod) => {
				if (gone) return
				target.replaceChildren()
				mounted.push(mount(mod.default, { target }))
			},
			(error) => {
				target.textContent = `This example didn't load: ${error instanceof Error ? error.message : String(error)}`
			},
		)
	}
	const places = [...root.querySelectorAll<HTMLElement>('[data-example]')]
	// The page scrolls in its own box, which clips what's outside it: the margin is measured from that box.
	let scroller: HTMLElement | null = root.parentElement
	while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
	const near =
		typeof IntersectionObserver === 'function' && places.length > 1
			? new IntersectionObserver(
					(seen) => {
						for (const s of seen) {
							if (!s.isIntersecting) continue
							near!.unobserve(s.target)
							start(s.target as HTMLElement)
						}
					},
					{ root: scroller, rootMargin: '100% 0px' },
				)
			: null
	for (const place of places) {
		if (near) near.observe(place)
		else start(place)
	}
	return () => {
		gone = true
		near?.disconnect()
		for (const m of mounted) void unmount(m)
	}
}
