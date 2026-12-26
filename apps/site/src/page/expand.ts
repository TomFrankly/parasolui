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
 * it's open. It grows out of its place on the page: its own edges ease from the box's to the
 * window's (and back on close), so what's in it is laid out at each frame's size and its width
 * limits and container queries move with the box rather than jumping at the start or end. What
 * else changes inside it full screen (`MORPHS`: its bar's height and room for Back, the hero's
 * window buttons, the editor's rows) eases from the page's look with it, and back. On the kit's
 * sheet easing; at once under reduced motion. That's layout each frame, which design rule 12 keeps
 * out of the kit's motion: here it's the point (the example's own layout is what the box shows
 * growing), and it's the box's one layout, not one per part.
 *
 * A phone's sections are still (sections/mount.ts), and so is the hero's demo (`stillHero`): an open
 * one is thawed, and frozen again on close.
 *
 * Opening one adds a history entry, so a phone's Back gesture (or the browser's Back) closes it
 * rather than leaving the page; closing it any other way uses that entry up.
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
	const { tip } = await import('./tips')
	// The title bar's tooltip host (main.ts) already draws the hero's; a section's button gets its own.
	tip(button, NAME, !chrome)
}

/**
 * On a phone the hero's demo is live but still, like the sections: a swipe over it scrolls the
 * page, the tabs still switch the demo, and a Try this demo bar at its bottom opens it full screen.
 */
export function stillHero(frame: HTMLElement, phone: MediaQueryList) {
	const app = frame.querySelector<HTMLElement>(':scope > .lp-app')
	if (!app) return
	const bar = document.createElement('div')
	bar.className = 'lp-open'
	const button = document.createElement('button')
	button.type = 'button'
	button.className = 'lp-btn lp-btn-primary parasol-focus'
	button.innerHTML = `${MAXIMIZE}Try this demo`
	button.addEventListener('click', () => void expand('hero'))
	bar.append(button)
	frame.append(bar)
	const set = () => {
		if (frame.hasAttribute('data-expanded')) return
		app.inert = phone.matches
		frame.toggleAttribute('data-frozen', phone.matches)
	}
	set()
	phone.addEventListener('change', set)
	heroFreeze = set
}
let heroFreeze: (() => void) | undefined

/** History entries this added for an open example: Back closes it. */
let entry = false
addEventListener('popstate', () => {
	// Back to its own entry, from the command bar opened over it (or closing): it stays.
	if (!entry || history.state?.expanded) return
	entry = false
	void collapse()
})

type Opened = {
	id: ExpandId
	box: HTMLElement
	placeholder: HTMLElement
	/** What had focus before it opened: it gets it back if it's in the box (a phone's Try this demo). */
	from: Element | null
	/** The page's parts this made inert, to wake on close. */
	inerted: HTMLElement[]
	/** The box's own role and names, put back on close. */
	attrs: [string, string | null][]
	/** Its corners' radius and edge's width on the page. */
	look: { radius: string; border: string }
	/** Its parts' look on the page, to ease back to. */
	page: Look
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
/** The box's edges over `rect`, as insets from the window's (`whole`), so it's laid out at that size; with its corners and edge there. */
function edgesAt(rect: DOMRect, whole: DOMRect, look: { radius: string; border: string }): Keyframe {
	return {
		top: `${rect.top - whole.top}px`,
		right: `${whole.right - rect.right}px`,
		bottom: `${whole.bottom - rect.bottom}px`,
		left: `${rect.left - whole.left}px`,
		borderRadius: look.radius,
		borderWidth: look.border,
	}
}
const filled: Keyframe = { top: '0px', right: '0px', bottom: '0px', left: '0px', borderRadius: '0px', borderWidth: '0px' }

/**
 * The parts inside a box whose look changes full screen (page.css, sections/editor), and what
 * changes. None of these sizes follows the box's, so easing them doesn't fight its layout.
 */
const MORPHS: [string, (keyof CSSStyleDeclaration & string)[]][] = [
	[':scope', ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']],
	['[data-x-bar]', ['height', 'paddingLeft', 'paddingRight', 'opacity', 'visibility']],
	[':scope > .lp-chrome > i', ['width', 'marginRight', 'opacity']],
	[':scope > .lp-chrome > .lp-tabs', ['marginLeft']],
	['.ed-modes', ['height', 'opacity', 'visibility']],
]
type Look = { el: HTMLElement; frame: Keyframe }[]
/** The morphing parts' look now. Read where the layout is clean, it costs no layout of its own. */
function lookOf(box: HTMLElement): Look {
	const look: Look = []
	for (const [sel, props] of MORPHS)
		for (const el of sel === ':scope' ? [box] : box.querySelectorAll<HTMLElement>(sel)) {
			const style = getComputedStyle(el)
			look.push({ el, frame: Object.fromEntries(props.map((p) => [p, style[p] as string])) })
		}
	return look
}
/** Eases each part from one look to the other, or (no `to`) to the look its styles give it now. */
function morph(from: Look, to: Look | undefined, t: KeyframeAnimationOptions) {
	return from.map(({ el, frame }, i) => el.animate(to?.[i]?.el === el ? [frame, to[i].frame] : [{ ...frame, offset: 0 }], t))
}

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

/**
 * Waits out the box's animations. Meanwhile the pointer passes through it: the rows it slides
 * under don't take and drop their hover each frame, which is a restyle a frame.
 */
async function moving(box: HTMLElement, anims: Animation[]) {
	if (!anims.length) return
	const was = box.style.pointerEvents
	box.style.pointerEvents = 'none'
	await Promise.all(anims.map((a) => a.finished)).catch(() => {})
	box.style.pointerEvents = was
}

const frame = () => new Promise((done) => requestAnimationFrame(done))
/** The page's scroll offset while an example fills the window. */
let heldAt = 0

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
	// Its page look, while the page's layout is still clean.
	const page = lookOf(box)
	const { bar, backdrop } = chrome()
	const style = getComputedStyle(box)
	const look = { radius: style.borderTopLeftRadius, border: style.borderTopWidth }
	// Keeps the box's room on the page while it's out of it.
	const placeholder = document.createElement('div')
	placeholder.className = 'lp-x-placeholder'
	placeholder.style.width = `${box.offsetWidth}px`
	placeholder.style.height = `${box.offsetHeight}px`
	placeholder.style.marginTop = style.marginTop
	placeholder.style.marginBottom = style.marginBottom
	box.before(placeholder)

	const attrs = ['role', 'aria-label', 'aria-labelledby', 'aria-describedby'].map((a): [string, string | null] => [a, box.getAttribute(a)])
	opened = { id, box, placeholder, from: document.activeElement, inerted: [], attrs, look, page }
	// A phone's still section (or hero) comes alive while it's open.
	sections?.freeze(box, false)
	if (id === 'hero') {
		box.removeAttribute('data-frozen')
		const app = box.querySelector<HTMLElement>(':scope > .lp-app')
		if (app) app.inert = false
	}
	history.pushState({ ...history.state, expanded: true }, '')
	entry = true
	box.setAttribute('role', 'region')
	box.setAttribute('aria-label', label(id))
	box.removeAttribute('aria-labelledby')
	box.removeAttribute('aria-describedby')
	// The page stops scrolling; a scroll bar that takes room stays, so the page under doesn't shift:
	// the page is held at its offset instead (page.css), and put back there on close.
	const root = document.documentElement
	const gutter = innerWidth > root.clientWidth
	heldAt = scrollY
	if (gutter) root.style.setProperty('--lp-x-top', `${-heldAt}px`)
	root.setAttribute('data-lp-expanded', gutter ? 'gutter' : '')
	// The window it fills, read before it's out of the page: it's first laid out at its place's size, not the window's.
	const whole = new DOMRect(0, 0, root.clientWidth, root.clientHeight)
	const t = timing()
	box.setAttribute('data-expanded', '')
	bar.setAttribute('data-open', '')
	backdrop.setAttribute('data-open', '')
	const anims = t.duration
		? [
				box.animate([edgesAt(first, whole, look), filled], t),
				...morph(page, undefined, t),
				bar.animate([{ transform: 'translateY(-100%)', opacity: 0 }, { transform: 'none', opacity: 1 }], t),
				backdrop.animate([{ opacity: 0 }, { opacity: 1 }], t),
			]
		: []
	opened.inerted = inertAround(box)
	addEventListener('keydown', onKeyFirst, true)
	addEventListener('keydown', onKey)
	bar.querySelector<HTMLElement>('.lp-x-back')!.focus({ preventScroll: true })
	await moving(box, anims)
	// Views that size themselves on the window's resize, not their own box's, measure again.
	dispatchEvent(new Event('resize'))
}

/** Puts the open example back in its place on the page. */
export async function collapse(): Promise<void> {
	await busy
	const was = opened
	if (!was || !bar || !backdrop) return
	opened = undefined
	// Closed by Back or Escape rather than history: its entry goes too, so Back then leaves as it would have.
	if (entry) {
		entry = false
		history.back()
	}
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
				box.animate([filled, edgesAt(to, from, was.look)], run),
				...morph(lookOf(box), was.page, run),
				bar!.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-100%)', opacity: 0 }], run),
				backdrop!.animate([{ opacity: 1 }, { opacity: 0 }], run),
			]
		}
		await moving(box, anims)
		// All in one frame: the box back in its place, then its animation's last frame let go.
		box.removeAttribute('data-expanded')
		bar!.removeAttribute('data-open')
		backdrop!.removeAttribute('data-open')
		placeholder.remove()
		for (const el of was.inerted) el.inert = false
		for (const [a, v] of was.attrs) if (v === null) box.removeAttribute(a)
		else box.setAttribute(a, v)
		const root = document.documentElement
		if (root.getAttribute('data-lp-expanded') === 'gutter') {
			root.removeAttribute('data-lp-expanded')
			root.style.removeProperty('--lp-x-top')
			scrollTo({ top: heldAt, behavior: 'instant' })
		} else root.removeAttribute('data-lp-expanded')
		for (const a of anims) a.cancel()
		if (was.id === 'hero') heroFreeze?.()
		else {
			const { freeze } = await import('../sections/mount')
			const { PHONE } = await import('./demos')
			freeze(box, matchMedia(PHONE).matches)
		}
		dispatchEvent(new Event('resize'))
		// Focus goes back to what opened it from inside the box (a phone's Try this demo), else the box's Full screen button.
		const from = was.from instanceof HTMLElement && was.from.isConnected ? was.from : null
		const back = (from && box.contains(from) ? from : null) ?? box.querySelector<HTMLElement>('.lp-x-open') ?? from
		back?.focus({ preventScroll: true })
	})()
	await busy
	busy = undefined
}
