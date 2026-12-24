// The room a page keeps for its scroll bar: put on the page as `--parasol-end-gutter`, and marked
// open while nothing scrolls. jsdom has no layout, so the sizes are made up and the observer's
// reports are sent by hand; what a layout costs is counted as reads of a width.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { pageGutter } from './open-gutter'

let report: (targets: Element[]) => void
let watched: Set<Element>
beforeEach(() => {
	vi.useFakeTimers()
	watched = new Set()
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(fn: (e: { target: Element }[]) => void) {
				report = (targets) => fn(targets.filter((t) => watched.has(t)).map((target) => ({ target })))
			}
			observe = (el: Element) => watched.add(el)
			unobserve = (el: Element) => watched.delete(el)
			disconnect = () => watched.clear()
		},
	)
})
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals(), document.body.replaceChildren()))

/** A page 300px wide whose scroll bar takes `bar.room` px, with `size.content` px of content in 500. A `late` bar keeps no room while nothing scrolls. */
function page(bar: { room: number; late?: boolean }, size: { content: number }) {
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
		offsetWidth: { get: () => (reads++, open.push(el.hasAttribute('data-gutter-open')), 300) },
		clientWidth: { get: () => 300 - (kept() || size.content > 500 ? bar.room : 0) },
		clientHeight: { value: 500 },
		scrollHeight: { get: () => Math.max(500, size.content) },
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
	expect(watched.size).toBe(0)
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
	expect([...watched]).toEqual(expect.arrayContaining([p.el, added]))
	expect(watched.has(p.inner)).toBe(false)
	const viewer = page({ room: 0 }, { content: 400 })
	viewer.el.setAttribute('data-empty', '')
	pageGutter(viewer.el)
	report([viewer.el, viewer.inner])
	const next = page({ room: 14 }, { content: 400 })
	pageGutter(next.el)
	expect(next.room()).toBe('14px')
	expect(next.reads()).toBe(0)
})

it('reads the room as a scroll starts, where the browser keeps none until then', () => {
	seen(0)
	const size = { content: 400 }
	const p = page({ room: 14, late: true }, size)
	pageGutter(p.el)
	report([p.el, p.inner])
	expect(p.room()).toBe('0px')
	expect(p.open()).toBe(true)
	size.content = 900
	report([p.el, p.inner])
	expect(p.open()).toBe(false)
	expect(p.room()).toBe('14px')
	// Before the scroll was closed: a page laid out again half way through keeps a wrong column in WebKit.
	expect(p.readOpen()).toBe(true)
})

it('leaves a page that grew as it was about to be measured to the browser’s own report', () => {
	seen(14)
	const size = { content: 400 }
	const p = page({ room: 14, late: true }, size)
	pageGutter(p.el)
	report([p.el, p.inner])
	report([p.el])
	const before = [p.room(), p.reads()]
	size.content = 900
	vi.advanceTimersByTime(300)
	expect([p.room(), p.reads()]).toEqual(before)
	report([p.el, p.inner])
	expect(p.room()).toBe('14px')
	expect(p.open()).toBe(false)
})
