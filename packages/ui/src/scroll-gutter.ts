// Keep the page still when an overlay locks scrolling.
//
// Bits UI's body scroll lock (Dialog, Select, DropdownMenu, ContextMenu: `preventScroll`, on by
// default) sets `overflow: hidden` on <body>. On a document that scrolls, that hides the
// viewport's scrollbar and its track, so `documentElement.clientWidth` grows by the scrollbar's
// width. Bits makes up for it with `padding-right` on <body>, which keeps text in place but not
// anything placed against the viewport: fixed and sticky bars, a fixed corner button, a
// full-width background. They all move sideways while the overlay is open.
//
// `keepScrollGutter()` swaps that padding for `scrollbar-gutter: stable` on <html> while the lock
// is on: the gutter keeps its width (blank, since nothing scrolls), so the viewport is the same
// width and nothing under the overlay moves. It's what Bits does itself when a page already sets
// a stable gutter. The lock itself stays: an open menu or dialog still stops the page under it
// from scrolling, as macOS menus do.
//
// It watches <body>'s inline style, since that's where Bits applies and removes the lock, and
// acts on Bits' own sign that it padded for a scrollbar (`--scrollbar-width`). Pages with overlay
// scrollbars, short pages and app shells get no padding from Bits, so nothing changes there.
// Mutation callbacks run before the next paint, so the padded frame is never drawn.
//
// The kit's overlay wrappers call it when they mount; it installs once per document.
// Unit tested in scroll-gutter.test.ts; scroll-lock.spec.ts checks every overlay in Chromium.

/** Bits' sign that it padded <body> for a hidden scrollbar. */
const LOCK_MARK = '--scrollbar-width'
const PADDING = ['padding-right', 'margin-right'] as const

type Inline = { value: string; priority: string }
type Keeper = {
	/** <body>'s own padding and margin, as last seen without the lock. */
	unlocked: Map<string, Inline>
	/** <html>'s inline gutter before the lock, while it's kept. */
	gutterBefore: Inline | null
}

const keepers = new WeakMap<Document, Keeper>()

function read(style: CSSStyleDeclaration, prop: string): Inline {
	return { value: style.getPropertyValue(prop), priority: style.getPropertyPriority(prop) }
}

function write(style: CSSStyleDeclaration, prop: string, { value, priority }: Inline) {
	if (value) style.setProperty(prop, value, priority)
	else style.removeProperty(prop)
}

function update(doc: Document, keeper: Keeper) {
	const body = doc.body
	const root = doc.documentElement
	if (!body) return
	const locked = body.style.getPropertyValue(LOCK_MARK) !== ''
	if (!locked) {
		if (keeper.gutterBefore) {
			write(root.style, 'scrollbar-gutter', keeper.gutterBefore)
			keeper.gutterBefore = null
		}
		for (const prop of PADDING) keeper.unlocked.set(prop, read(body.style, prop))
		return
	}
	if (keeper.gutterBefore) return
	keeper.gutterBefore = read(root.style, 'scrollbar-gutter')
	root.style.setProperty('scrollbar-gutter', 'stable')
	// Bits' padding stands in for the scrollbar, which the gutter now keeps: put back the page's
	// own. Bits restores the same values from its snapshot when the lock comes off.
	for (const prop of PADDING) write(body.style, prop, keeper.unlocked.get(prop) ?? { value: '', priority: '' })
}

/** Start keeping the scrollbar gutter while Bits UI locks scrolling. Safe to call often. */
export function keepScrollGutter(doc: Document | undefined = globalThis.document): void {
	if (!doc?.documentElement || typeof MutationObserver === 'undefined' || keepers.has(doc)) return
	const keeper: Keeper = { unlocked: new Map(), gutterBefore: null }
	keepers.set(doc, keeper)
	const start = () => {
		if (!doc.body) return
		update(doc, keeper)
		// Our own writes come back as records; `update` is idempotent, so they settle at once.
		new MutationObserver(() => update(doc, keeper)).observe(doc.body, { attributes: true, attributeFilter: ['style'] })
	}
	if (doc.body) start()
	else doc.addEventListener('DOMContentLoaded', start, { once: true })
}
