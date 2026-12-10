/**
 * Mounts each live section into its box (`.lp-media[data-section]` in index.html) once the box comes
 * within 600px of the window, once. The boxes have fixed sizes, so nothing moves when one mounts; a
 * section that is missing or fails to load leaves its placeholder.
 */
import { mount } from 'svelte'
import { SECTIONS, type SectionId } from './registry'

/**
 * The box's state, for the first-load test: `data-loading` once its code is asked for (with a
 * `section:<id>` performance mark), then `data-mounted`, or `data-missing` if it has no section yet.
 */
async function load(box: HTMLElement) {
	const id = box.dataset.section as SectionId
	const get = SECTIONS[id]
	if (!get) return box.setAttribute('data-missing', '')
	performance.mark(`section:${id}`)
	box.setAttribute('data-loading', '')
	try {
		const Section = await get()
		box.replaceChildren()
		mount(Section, { target: box })
		box.setAttribute('data-mounted', '')
	} catch (error) {
		box.setAttribute('data-missing', '')
		console.error(`The ${id} section didn't load`, error)
	}
}

export function mountSections() {
	const seen = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue
				seen.unobserve(entry.target)
				void load(entry.target as HTMLElement)
			}
		},
		// css-size-in-js-ok: how far ahead to start loading, an observer setting, not a size on the page.
		{ rootMargin: '600px 0px' },
	)
	for (const box of document.querySelectorAll<HTMLElement>('.lp-media[data-section]')) seen.observe(box)
}
