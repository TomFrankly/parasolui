/**
 * Opens one of the page's live examples to fill the window (not the browser's full-screen mode),
 * with a Back button that puts it back in its place. The site's command bar lists them under Demos.
 *
 * There is one top bar: the example's own. Back floats over that bar's start (`.lp-x-bar`), and the
 * bar, marked `[data-x-bar]` (the hero window's title bar, a section's switcher strip), makes room
 * for it and drops what only a window on the page needs (the hero's traffic lights). The block
 * editor has no bar on the page: full screen, its writing modes make one, at Back's row's end.
 *
 * The example is never moved or remounted: its own box turns `position: fixed` over the page
 * (`[data-expanded]`, page.css's "Full-screen examples"), and a placeholder of its size keeps its
 * room in the page, so whatever it holds (the demo on show, a table's scroll) carries over and its
 * views measure the bigger box themselves. The rest of the page is inert and doesn't scroll while
 * it's open. It grows out of its place on the page: laid out at full size from the start, it is
 * drawn where the box was and clipped to the box's size, then both ease to the whole window (and
 * back on close), on the kit's sheet easing; at once under reduced motion.
 *
 * A phone's sections are still (sections/mount.ts): an open one is thawed, and frozen again on close.
 */
export type ExpandId = 'hero' | 'data-views' | 'editor' | 'shell'

/** The examples that can fill the window, in page order, with the names the command bar shows. */
export const EXPANDABLE: { id: ExpandId; label: string }[] = [
	{ id: 'hero', label: 'Demo apps' },
	{ id: 'data-views', label: 'Data views' },
	{ id: 'editor', label: 'Block editor' },
	{ id: 'shell', label: 'Desktop layouts' },
]

const NAME = 'Full screen'
const label = (id: ExpandId) => EXPANDABLE.find((e) => e.id === id)!.label
const boxFor = (id: ExpandId) =>
	document.querySelector<HTMLElement>(id === 'hero' ? '.lp-stage > .lp-frame' : `.lp-media[data-section="${id}"]`)

/** Lucide's maximize-2 and arrow-left. */
const MAXIMIZE = '<svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>'
const BACK = '<svg class="lp-i" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 19-7-7 7-7M19 12H5" /></svg>'

/**
 * The example's Full screen button: at the end of the hero window's title bar, or over a section
 * box's top-right corner. Its name is a kit tooltip.
 */
export async function addExpandButton(id: ExpandId, box: HTMLElement) {
	if (box.querySelector('.lp-x-open')) return
	const button = document.createElement('button')
	button.type = 'button'
	button.setAttribute('aria-label', NAME)
	button.innerHTML = MAXIMIZE
	button.addEventListener('click', () => void expand(id))
	const chrome = id === 'hero' ? box.querySelector<HTMLElement>(':scope > .lp-chrome') : null
	button.className = `lp-x-open ${chrome ? 'parasol-focus-inset' : 'parasol-focus'}`
	if (chrome) chrome.append(button)
	else box.append(button)
	const [{ mount }, { shellTooltip, ShellTooltipHost }] = await Promise.all([import('svelte'), import('@parasolui/ui/desktop')])
	// The title bar's tooltip host (main.ts) already draws the hero's; a section's button gets its own.
	if (!chrome) mount(ShellTooltipHost, { target: document.body, props: { root: button } })
	shellTooltip(NAME)(button)
}

type Opened = {
	id: ExpandId
	box: HTMLElement
	placeholder: HTMLElement
	/** What had focus before it opened: it gets it back if it's in the box (a phone's Try it). */
	from: Element | null
	/** The page's parts this made inert, to wake on close. */
	inerted: HTMLElement[]
	/** The box's own role and names, put back on close. */
	attrs: [string, string | null][]
	/** Its corners' radius on the page. */
	radius: string
}
let opened: Opened | undefined
let busy: Promise<void> | undefined
let bar: HTMLElement | undefined
let backdrop: HTMLElement | undefined

const still = matchMedia('(prefers-reduced-motion: reduce)')
/** A CSS time in ms: the kit's stylesheet writes "320ms" in development and ".32s" once minified. */
function ms(time: string, fallback: number) {
	const n = parseFloat(time)
	if (!Number.isFinite(n)) return fallback
	return /ms\s*$/.test(time) ? n : n * 1000
}
function timing(): KeyframeAnimationOptions {
	const root = getComputedStyle(document.documentElement)
	return {
		duration: still.matches ? 0 : ms(root.getPropertyValue('--parasol-duration-page'), 320),
		easing: root.getPropertyValue('--parasol-ease-sheet').trim() || 'ease-out',
	}
}
/** The box, laid out at `at`, drawn over `rect` instead: moved there and clipped to its size. */
function drawnAt(rect: DOMRect, at: DOMRect, radius: string): Keyframe {
	return {
		transform: `translate(${rect.left - at.left}px, ${rect.top - at.top}px)`,
		clipPath: `inset(0 ${Math.max(0, at.width - rect.width)}px ${Math.max(0, at.height - rect.height)}px 0 round ${radius})`,
	}
}
const whole: Keyframe = { transform: 'none', clipPath: 'inset(0 0 0 0 round 0px)' }

function chrome() {
	if (bar && backdrop) return { bar, backdrop }
	backdrop = document.createElement('div')
	backdrop.className = 'lp-x-backdrop'
	bar = document.createElement('div')
	bar.className = 'lp-x-bar'
	bar.innerHTML = `<button type="button" class="lp-x-back parasol-focus" aria-label="Back">${BACK}<span>Back</span></button>`
	const back = bar.querySelector('button')!
	back.addEventListener('click', () => void collapse())
	// First in the page (in its stacking context, which the box can't leave), so Tab goes from Back into the example.
	;(document.querySelector('.lp') ?? document.body).prepend(backdrop, bar)
	// A narrow window shows Back's arrow only (page.css), with its name as a kit tooltip.
	void import('./tips').then(({ nameTips }) => nameTips(bar!, [back]))
	return { bar, backdrop }
}

/** Makes everything on the page but the box inert (not what's already inert), and returns it. */
function inertAround(box: HTMLElement) {
	const page = box.closest<HTMLElement>('.lp') ?? document.body
	const done: HTMLElement[] = []
	for (let el: HTMLElement = box; el !== page && el.parentElement; el = el.parentElement)
		for (const sibling of el.parentElement.children)
			if (sibling !== el && sibling !== bar && sibling !== backdrop && sibling instanceof HTMLElement && !sibling.inert) {
				sibling.inert = true
				done.push(sibling)
			}
	return done
}

/** An overlay of the example's own that is open (a dialog, menu, popover or list), which an Escape closes. */
const OVERLAY = ':is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"])[data-state="open"]'
/** Whether an overlay was open as the Escape went down: by the time it bubbles here, the overlay has closed. */
let overlayAtKey = false
function onKeyFirst(event: KeyboardEvent) {
	if (event.key === 'Escape') overlayAtKey = !!document.querySelector(OVERLAY)
}
function onKey(event: KeyboardEvent) {
	// A menu or dialog of the example's own takes Escape first.
	if (event.key !== 'Escape' || event.defaultPrevented || overlayAtKey || !opened) return
	event.preventDefault()
	void collapse()
}

const frame = () => new Promise((done) => requestAnimationFrame(done))

/** Fills the window with that example (scrolling it into place and loading it first if needed). */
export async function expand(id: ExpandId): Promise<void> {
	await busy
	if (opened?.id === id) return
	if (opened) await collapse()
	const box = boxFor(id)
	if (!box) return
	busy = open(id, box)
	await busy
	busy = undefined
}

async function open(id: ExpandId, box: HTMLElement) {
	const sections = id === 'hero' ? undefined : await import('../sections/mount')
	if (sections && !box.hasAttribute('data-mounted')) {
		await sections.loadSection(box)
		await frame()
	}
	// From afar (the command bar), it opens out of its place on the page, so the page is there on close.
	let first = box.getBoundingClientRect()
	if (first.bottom < 0 || first.top > innerHeight) {
		box.scrollIntoView({ block: 'center', behavior: 'instant' })
		first = box.getBoundingClientRect()
	}
	const { bar, backdrop } = chrome()
	const style = getComputedStyle(box)
	const radius = style.borderTopLeftRadius
	// Keeps the box's room on the page while it's out of it.
	const placeholder = document.createElement('div')
	placeholder.className = 'lp-x-placeholder'
	placeholder.style.width = `${box.offsetWidth}px`
	placeholder.style.height = `${box.offsetHeight}px`
	placeholder.style.marginTop = style.marginTop
	placeholder.style.marginBottom = style.marginBottom
	box.before(placeholder)

	const attrs = ['role', 'aria-label', 'aria-labelledby', 'aria-describedby'].map((a): [string, string | null] => [a, box.getAttribute(a)])
	opened = { id, box, placeholder, from: document.activeElement, inerted: [], attrs, radius }
	// A phone's still section comes alive while it's open.
	sections?.freeze(box, false)
	box.setAttribute('role', 'region')
	box.setAttribute('aria-label', label(id))
	box.removeAttribute('aria-labelledby')
	box.removeAttribute('aria-describedby')
	// The page stops scrolling; a scroll bar that takes room keeps it, so the page under doesn't reflow.
	const root = document.documentElement
	root.setAttribute('data-lp-expanded', innerWidth > root.clientWidth ? 'gutter' : '')
	box.setAttribute('data-expanded', '')
	bar.setAttribute('data-open', '')
	backdrop.setAttribute('data-open', '')
	opened.inerted = inertAround(box)
	addEventListener('keydown', onKeyFirst, true)
	addEventListener('keydown', onKey)
	bar.querySelector<HTMLElement>('.lp-x-back')!.focus({ preventScroll: true })
	// Views that size themselves on the window's resize, not their own box's, measure again.
	dispatchEvent(new Event('resize'))

	const t = timing()
	if (!t.duration) return
	const last = box.getBoundingClientRect()
	await Promise.all([
		box.animate([drawnAt(first, last, radius), whole], t).finished,
		bar.animate([{ transform: 'translateY(-100%)', opacity: 0 }, { transform: 'none', opacity: 1 }], t).finished,
		backdrop.animate([{ opacity: 0 }, { opacity: 1 }], t).finished,
	]).catch(() => {})
}

/** Puts the open example back in its place on the page. */
export async function collapse(): Promise<void> {
	await busy
	const was = opened
	if (!was || !bar || !backdrop) return
	opened = undefined
	removeEventListener('keydown', onKey)
	removeEventListener('keydown', onKeyFirst, true)
	const { box, placeholder } = was
	const t = timing()
	busy = (async () => {
		let anims: Animation[] = []
		if (t.duration) {
			const from = box.getBoundingClientRect()
			const to = placeholder.getBoundingClientRect()
			const run = { ...t, fill: 'forwards' as const }
			anims = [
				box.animate([whole, drawnAt(to, from, was.radius)], run),
				bar!.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-100%)', opacity: 0 }], run),
				backdrop!.animate([{ opacity: 1 }, { opacity: 0 }], run),
			]
			await Promise.all(anims.map((a) => a.finished)).catch(() => {})
		}
		// All in one frame: the box back in its place, then its animation's last frame let go.
		box.removeAttribute('data-expanded')
		bar!.removeAttribute('data-open')
		backdrop!.removeAttribute('data-open')
		placeholder.remove()
		for (const el of was.inerted) el.inert = false
		for (const [a, v] of was.attrs) if (v === null) box.removeAttribute(a)
		else box.setAttribute(a, v)
		document.documentElement.removeAttribute('data-lp-expanded')
		for (const a of anims) a.cancel()
		if (was.id !== 'hero') {
			const { freeze } = await import('../sections/mount')
			const { PHONE } = await import('./demos')
			freeze(box, matchMedia(PHONE).matches)
		}
		dispatchEvent(new Event('resize'))
		// Focus goes back to what opened it from inside the box (a phone's Try it), else the box's Full screen button.
		const from = was.from instanceof HTMLElement && was.from.isConnected ? was.from : null
		const back = (from && box.contains(from) ? from : null) ?? box.querySelector<HTMLElement>('.lp-x-open') ?? from
		back?.focus({ preventScroll: true })
	})()
	await busy
	busy = undefined
}
