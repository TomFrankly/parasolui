/**
 * Mounts each live section into its box (`.lp-media[data-section]` in index.html) once the box comes
 * within 600px of the window, once. The boxes have fixed sizes, so nothing moves when one mounts; a
 * section that is missing or fails to load leaves its placeholder.
 *
 * On a phone (PHONE in page/demos.ts) a section is the real thing but still: its content is inert,
 * so a swipe over it scrolls the page, and a bar at its bottom opens its full demo instead (or, for
 * the icon picker and the formula editor, opens them in a sheet). A strip marked
 * `[data-section-controls]` stays live: only what sits beside it is frozen.
 */
import { mount } from 'svelte'
import { PHONE, SECTION_DEMOS } from '../page/demos'
import { SECTIONS, type SectionId } from './registry'
import type { ExpandId } from '../page/expand'

const phone = matchMedia(PHONE)

/** The sections a phone tries in a sheet, with the sheet's title. */
const SHEETS: Partial<Record<SectionId, string>> = { icons: 'Icon picker', formula: 'Formula editor' }

/**
 * The box's state, for the first-load test: `data-loading` once its code is asked for (with a
 * `section:<id>` performance mark), then `data-mounted`, or `data-missing` if it has no section yet.
 * Once per box: see loadSection.
 */
async function load(box: HTMLElement) {
	const id = box.dataset.section as SectionId
	const get = SECTIONS[id]
	if (!get) return box.setAttribute('data-missing', '')
	performance.mark(`section:${id}`)
	box.setAttribute('data-loading', '')
	try {
		const Section = await get()
		// A box of its own for the section's content, laid out as if it weren't there, so it can be frozen whole.
		const view = document.createElement('div')
		view.className = 'lp-view'
		box.replaceChildren(view)
		mount(Section, { target: view })
		box.setAttribute('data-mounted', '')
		box.append(bar(box, id))
		freeze(box, phone.matches)
		// Its Full screen button, for the examples that have one.
		void import('../page/expand').then(({ EXPANDABLE, addExpandButton }) => {
			if (EXPANDABLE.some((e) => e.id === id)) void addExpandButton(id as ExpandId, box)
		})
	} catch (error) {
		box.setAttribute('data-missing', '')
		console.error(`The ${id} section didn't load`, error)
	}
}

const loads = new WeakMap<HTMLElement, Promise<void>>()
/** Loads the section into its box now (once), wherever the page is: the full-screen examples (page/expand.ts) ask before the box is near. */
export function loadSection(box: HTMLElement): Promise<void> {
	let done = loads.get(box)
	if (!done) loads.set(box, (done = load(box)))
	return done
}

/** The bar a phone shows over the bottom of a still section: its full demo, or a sheet to try it in. */
function bar(box: HTMLElement, id: SectionId) {
	const bar = document.createElement('div')
	bar.className = 'lp-open'
	const arrow = '<svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10M7 17 17 7" /></svg>'
	const sheet = SHEETS[id]
	if (sheet) {
		const button = document.createElement('button')
		button.type = 'button'
		button.className = 'lp-btn parasol-focus'
		button.textContent = 'Try it'
		button.addEventListener('click', () => void trySheet(button, id, sheet))
		bar.append(button)
	} else {
		const full = document.getElementById('hero-full')!.getAttribute('href')!.split('?')[0]
		const link = document.createElement('a')
		link.className = 'lp-btn parasol-focus'
		// link-ok: the page's own demos page (set at build time) and a demo id from SECTION_DEMOS, not user input.
		link.href = `${full}?demo=${SECTION_DEMOS[id] ?? 'data'}`
		link.innerHTML = `Open full demo${arrow}`
		bar.append(link)
	}
	return bar
}

/** Opens the section's part in a sheet over the page; focus comes back to the button as it closes. */
async function trySheet(button: HTMLElement, id: SectionId, title: string) {
	const [{ default: TrySheet }, Section] = await Promise.all([import('../page/TrySheet.svelte'), SECTIONS[id]!()])
	const host = document.createElement('div')
	document.body.append(host)
	const { unmount } = await import('svelte')
	const sheet = mount(TrySheet, {
		target: host,
		props: {
			title,
			Section,
			onclosed: () => {
				void unmount(sheet)
				host.remove()
				button.focus({ preventScroll: true })
			},
		},
	})
}

/**
 * Freezes the section's content, or thaws it. What it freezes is inert: out of the tab order and
 * the accessibility tree, and not hit by a finger, so a swipe over it scrolls the page. The box says
 * what's in it instead, from the section's own heading and lede.
 */
export function freeze(box: HTMLElement, on: boolean) {
	const view = box.querySelector<HTMLElement>(':scope > .lp-view')
	if (!view) return
	const controls = [...view.querySelectorAll<HTMLElement>('[data-section-controls]')]
	const still = controls.length ? controls.flatMap((c) => [...c.parentElement!.children].filter((s) => !s.hasAttribute('data-section-controls'))) : [view]
	for (const el of still) (el as HTMLElement).inert = on
	box.toggleAttribute('data-frozen', on)
	const heading = box.closest('.lp-cell, .lp-sec')?.querySelector<HTMLElement>('h2, h3')
	if (!heading) return
	const lede = heading.nextElementSibling?.matches('p') ? (heading.nextElementSibling as HTMLElement) : null
	heading.id ||= `${box.dataset.section}-title`
	if (lede) lede.id ||= `${box.dataset.section}-lede`
	if (on) {
		box.setAttribute('role', 'group')
		box.setAttribute('aria-labelledby', heading.id)
		if (lede) box.setAttribute('aria-describedby', lede.id)
	} else for (const a of ['role', 'aria-labelledby', 'aria-describedby']) box.removeAttribute(a)
}

export function mountSections() {
	const seen = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue
				seen.unobserve(entry.target)
				void loadSection(entry.target as HTMLElement)
			}
		},
		// css-size-in-js-ok: how far ahead to start loading, an observer setting, not a size on the page.
		{ rootMargin: '600px 0px' },
	)
	const boxes = [...document.querySelectorAll<HTMLElement>('.lp-media[data-section]')]
	for (const box of boxes) seen.observe(box)
	// A window that turns into a phone's (or back) freezes the sections already in, or thaws them.
	phone.addEventListener('change', () => {
		for (const box of boxes) if (box.hasAttribute('data-mounted') && !box.hasAttribute('data-expanded')) freeze(box, phone.matches)
	})
}
