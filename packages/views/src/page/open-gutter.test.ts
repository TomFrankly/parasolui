// The room a page keeps for its scroll bar: put on the page as `--parasol-end-gutter`, and marked
// open while nothing scrolls. jsdom has no layout, so the sizes are made up and the observer's
// reports are sent by hand; what a layout costs is counted as reads of a width.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { pageGutter as shared } from './open-gutter'

/** Every observer made, in order: what it calls, and what it watches. */
let observers: { fn: (e: { target: Element }[]) => void; watched: Set<Element> }[]
/** Each observer hears of the targets it watches, in the order they were made, as a browser tells them. */
const report = (targets: Element[]) => {
	for (const o of observers) {
		const mine = targets.filter((t) => o.watched.has(t))
		if (mine.length) o.fn(mine.map((target) => ({ target })))
	}
}
const watched = () => new Set(observers.flatMap((o) => [...o.watched]))
let pageGutter = shared
beforeEach(() => {
	pageGutter = shared
	vi.useFakeTimers()
	observers = []
	vi.stubGlobal(
		'ResizeObserver',
		class {
			watched = new Set<Element>()
			constructor(fn: (e: { target: Element }[]) => void) {
				observers.push({ fn, watched: this.watched })
			}
			observe = (el: Element) => this.watched.add(el)
			unobserve = (el: Element) => this.watched.delete(el)
			disconnect = () => this.watched.clear()
		},
	)
})
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals(), vi.restoreAllMocks(), document.body.replaceChildren()))

/** A page 300px wide whose scroll bar takes `bar.room` px, with `size.content` px of content in 500. A `late` bar keeps no room while nothing scrolls. */
function page(bar: { room: number; late?: boolean }, size: { content: number; hidden?: boolean }) {
	const article = document.createElement('article')
	article.className = 'dv-page'
	const el = document.createElement('div')
	const inner = document.createElement('div')
	el.append(inner)
	article.append(el)
	document.body.append(article)
	let reads = 0
	const open: boolean[] = []
	const kept = () => !bar.late && (!el.hasAttribute('data-gutter-open') || el.style.getPropertyValue('scrollbar-gutter') === 'stable')
	Object.defineProperties(el, {
		offsetWidth: { get: () => (reads++, open.push(el.hasAttribute('data-gutter-open')), size.hidden ? 0 : 300) },
		clientWidth: { get: () => (size.hidden ? 0 : 300) - (size.hidden ? 0 : kept() || size.content > 500 ? bar.room : 0) },
		clientHeight: { get: () => (size.hidden ? 0 : 500) },
		scrollHeight: { get: () => (size.hidden ? 0 : Math.max(500, size.content)) },
	})
	return { article, el, inner, room: () => article.style.getPropertyValue('--parasol-end-gutter'), open: () => el.hasAttribute('data-gutter-open'), reads: () => reads, readOpen: () => open.at(-1) }
}
/** A page seen before, whose scroll bar took `room` px: what the next one starts with. */
function seen(room: number) {
	const p = page({ room }, { content: 900 })
	pageGutter(p.el)
	report([p.el, p.inner])
}

it('puts the scroll bar’s room on the page, and is open while its content fits', () => {
	const size = { content: 400 }
	const p = page({ room: 14 }, size)
	const off = pageGutter(p.el)
	expect(p.room()).toBe('14px')
	report([p.el, p.inner])
	expect(p.open()).toBe(true)
	expect(p.room()).toBe('14px')
	size.content = 900
	report([p.inner])
	expect(p.open()).toBe(false)
	size.content = 500
	report([p.inner])
	expect(p.open()).toBe(true)
	off()
	expect(watched().size).toBe(0)
})

it('starts the next page with the last one’s room, measuring only once its layout is done', () => {
	seen(14)
	const next = page({ room: 14 }, { content: 900 })
	pageGutter(next.el)
	expect(next.room()).toBe('14px')
	expect(next.reads()).toBe(0)
	// A different bar (the system's setting changed since): right before the page paints.
	const thin = page({ room: 0 }, { content: 900 })
	pageGutter(thin.el)
	report([thin.el, thin.inner])
	expect(thin.room()).toBe('0px')
	expect(thin.open()).toBe(false)
})

it('measures an open scroll once a resize has stopped, not at each step of it', () => {
	seen(14)
	const bar = { room: 14 }
	const p = page(bar, { content: 400 })
	pageGutter(p.el)
	report([p.el, p.inner])
	const before = p.reads()
	bar.room = 10
	for (let i = 0; i < 20; i++) (report([p.el]), vi.advanceTimersByTime(16))
	expect(p.reads()).toBe(before)
	vi.advanceTimersByTime(300)
	expect(p.reads()).toBe(before + 1)
	expect(p.room()).toBe('10px')
	expect(p.open()).toBe(true)
	expect(p.el.style.getPropertyValue('scrollbar-gutter')).toBe('')
})

it('measures an open scroll at once when the zoom changed', () => {
	seen(14)
	const bar = { room: 14 }
	const p = page(bar, { content: 400 })
	pageGutter(p.el)
	report([p.el, p.inner])
	bar.room = 7
	vi.stubGlobal('devicePixelRatio', devicePixelRatio * 2)
	report([p.el])
	expect(p.room()).toBe('7px')
})

it('watches what’s added to the page, and an app’s own viewer isn’t the next page’s room', async () => {
	seen(14)
	const p = page({ room: 14 }, { content: 400 })
	pageGutter(p.el)
	const added = document.createElement('div')
	p.el.append(added)
	p.inner.remove()
	await Promise.resolve()
	expect([...watched()]).toEqual(expect.arrayContaining([p.el, added]))
	expect(watched().has(p.inner)).toBe(false)
	const viewer = page({ room: 0 }, { content: 400 })
	viewer.el.setAttribute('data-empty', '')
	pageGutter(viewer.el)
	report([viewer.el, viewer.inner])
	const next = page({ room: 14 }, { content: 400 })
	pageGutter(next.el)
	expect(next.room()).toBe('14px')
	expect(next.reads()).toBe(0)
})

it('leaves a page that grew as it was about to be measured to the browser’s own report', () => {
	seen(14)
	const size = { content: 400 }
	const p = page({ room: 14 }, size)
	pageGutter(p.el)
	report([p.el, p.inner])
	report([p.el])
	const before = p.reads()
	size.content = 900
	vi.advanceTimersByTime(300)
	expect(p.reads()).toBe(before)
	report([p.el, p.inner])
	expect(p.room()).toBe('14px')
	expect(p.open()).toBe(false)
})

it('measures nothing while the page is hidden, so it’s right as it shows again', async () => {
	seen(14)
	const size = { content: 400, hidden: false }
	const p = page({ room: 14 }, size)
	pageGutter(p.el)
	report([p.el, p.inner])
	// Hidden just after a resize, before it's measured again.
	report([p.el])
	size.hidden = true
	vi.advanceTimersByTime(1000)
	expect(p.room()).toBe('14px')
	report([p.el, p.inner])
	vi.advanceTimersByTime(1000)
	expect(p.room()).toBe('14px')
	size.hidden = false
	report([p.el, p.inner])
	expect([p.room(), p.open()]).toEqual(['14px', true])
	// One that scrolls: another page started meanwhile has the bar's room too.
	const long = { content: 900, hidden: false }
	const scrolled = page({ room: 14 }, long)
	pageGutter(scrolled.el)
	report([scrolled.el, scrolled.inner])
	long.hidden = true
	report([scrolled.el, scrolled.inner])
	expect([scrolled.room(), scrolled.open()]).toEqual(['14px', false])
	const other = page({ room: 14 }, { content: 900 })
	pageGutter(other.el)
	expect(other.room()).toBe('14px')
	// One that starts hidden isn't what the next page starts with.
	await afresh()
	size.hidden = true
	pageGutter(p.el)
	report([p.el, p.inner])
	const next = page({ room: 14 }, { content: 900 })
	pageGutter(next.el)
	expect(next.room()).toBe('14px')
})

it('measures a short page at once when it takes the place of an app’s own viewer', () => {
	seen(14)
	const bar = { room: 0 }
	const p = page(bar, { content: 400 })
	p.el.setAttribute('data-empty', '')
	pageGutter(p.el)
	report([p.el, p.inner])
	vi.advanceTimersByTime(1000)
	expect(p.room()).toBe('0px')
	p.el.removeAttribute('data-empty')
	bar.room = 14
	report([p.el, p.inner])
	expect([p.room(), p.open()]).toEqual(['14px', true])
	// Once: from then on it waits for a resize to stop, as any page does.
	const reads = p.reads()
	report([p.el])
	expect(p.reads()).toBe(reads)
})

/** With nothing known yet of the browser or the last page, which the module keeps. */
async function afresh() {
	vi.resetModules()
	;({ pageGutter } = await import('./open-gutter'))
}
/** A browser that keeps no room for a bar until something scrolls, as WebKit. */
function keepsNone(bar: number) {
	vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(99)
	vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
		return this.style.overflow === 'scroll' ? 99 - bar : 99
	})
}

it('opens or closes the scroll, then measures, at every size where the browser keeps no room until it scrolls', { timeout: 30_000 }, async () => {
	await afresh()
	keepsNone(14)
	const size = { content: 400 }
	const p = page({ room: 14, late: true }, size)
	const off = pageGutter(p.el)
	expect(document.body.children).toHaveLength(1)
	expect([p.room(), p.open()]).toEqual(['0px', true])
	size.content = 900
	// Closed before its room is read: the other way round, WebKit leaves the column where it was in between.
	report([p.el, p.inner])
	expect([p.room(), p.open(), p.readOpen()]).toEqual(['14px', false, false])
	size.content = 400
	report([p.inner])
	expect([p.room(), p.open()]).toEqual(['14px', true])
	report([p.el])
	expect([p.room(), p.open()]).toEqual(['0px', true])
	const reads = p.reads()
	vi.advanceTimersByTime(1000)
	expect(p.reads()).toBe(reads)
	const added = document.createElement('div')
	p.el.append(added)
	await Promise.resolve()
	expect(watched().has(added)).toBe(true)
	// The next page starts with what it measures itself, not with this one's.
	size.content = 900
	report([p.el])
	const next = page({ room: 14, late: true }, { content: 400 })
	pageGutter(next.el)()
	expect(next.reads()).toBeGreaterThan(0)
	off()
	expect(watched().size).toBe(0)
})

it('asks the browser how it keeps room once, and again after a page’s room has changed', { timeout: 30_000 }, async () => {
	await afresh()
	const made = vi.spyOn(document, 'createElement')
	const probes = () => made.mock.results.filter((r) => (r.value as HTMLElement).style.width === '99px').length
	seen(14)
	seen(14)
	expect(probes()).toBe(1)
	seen(0)
	expect(probes()).toBe(1)
	keepsNone(14)
	const p = page({ room: 14, late: true }, { content: 400 })
	pageGutter(p.el)
	expect(probes()).toBe(2)
	expect(p.room()).toBe('0px')
	expect(p.reads()).toBeGreaterThan(0)
})
