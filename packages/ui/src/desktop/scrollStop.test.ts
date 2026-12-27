// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { markScrolls, needsStop, scrollStop } from './scrollStop'

/** A box that scrolls (or not) by its sizes, as jsdom does no layout. */
function box(html: string, scrolls: boolean) {
	const el = document.createElement('div')
	el.style.overflowY = 'auto'
	el.innerHTML = html
	Object.defineProperty(el, 'clientHeight', { value: 100 })
	Object.defineProperty(el, 'scrollHeight', { value: scrolls ? 300 : 100, configurable: true })
	document.body.append(el)
	return el
}

describe('scrollStop', () => {
	it('a region that scrolls with nothing focusable inside needs its own tab stop', () => {
		expect(needsStop(box('<p>Release notes</p>', true))).toBe(true)
	})
	it('one that holds a button or a link, or does not scroll, does not', () => {
		expect(needsStop(box('<button>Copy</button>', true))).toBe(false)
		expect(needsStop(box('<a href="/x">x</a>', true))).toBe(false)
		expect(needsStop(box('<p>Short</p>', false))).toBe(false)
	})
	it('a disabled button or a tabindex -1 element is no stop', () => {
		expect(needsStop(box('<button disabled>Copy</button><div tabindex="-1">x</div>', true))).toBe(true)
	})
	it('follows what is added and removed inside, and reads no layout while something there takes focus', async () => {
		const el = box('<div><p>Notes</p></div>', true)
		let read = 0
		Object.defineProperty(el, 'scrollHeight', { get: () => (read++, 300) })
		const inside = el.firstElementChild!
		const change = async (html: string) => {
			read = 0
			inside.innerHTML = html
			await new Promise((r) => setTimeout(r))
			return el.getAttribute('tabindex')
		}
		const stop = scrollStop()(el)
		expect(el.getAttribute('tabindex')).toBe('0')
		expect(await change('<p>Notes</p><button>Copy</button>')).toBeNull()
		expect(read).toBe(0)
		expect(await change('<p>Longer notes</p><button>Copy</button>')).toBeNull()
		expect(read).toBe(0)
		expect(await change('<p>Notes</p>')).toBe('0')
		stop()
	})
	it('watches every child for its size, the new ones as they come, and each of them once', async () => {
		const watched: Element[] = []
		vi.stubGlobal('ResizeObserver', class { observe(e: Element): void { watched.push(e) } disconnect(): void {} })
		const el = box('<p>1</p><p>2</p>', true)
		const stop = scrollStop()(el)
		expect(watched).toEqual([el, ...el.children])
		watched.length = 0
		const deep = document.createElement('b')
		el.firstElementChild!.append(deep)
		el.append('text', document.createElement('p'))
		el.prepend(document.createElement('h2'))
		document.createElement('div').append(el.children[1])
		await new Promise((r) => setTimeout(r))
		expect(new Set(watched)).toEqual(new Set([el.firstElementChild, el.lastElementChild]))
		stop()
		vi.unstubAllGlobals()
	})
})

describe('markScrolls', () => {
	it('marks the axis it scrolls on, follows a change in its content, and clears on removal', async () => {
		const el = document.createElement('div')
		el.style.overflowX = 'auto'
		el.style.overflowY = 'auto'
		let tall = 100
		Object.defineProperty(el, 'clientHeight', { value: 100 })
		Object.defineProperty(el, 'scrollHeight', { get: () => tall })
		Object.defineProperty(el, 'clientWidth', { value: 200 })
		Object.defineProperty(el, 'scrollWidth', { value: 200 })
		document.body.append(el)
		const stop = markScrolls()(el)
		// Grown to fit its rows: nothing to scroll, so no mark and the wheel goes on to the page.
		expect(el.hasAttribute('data-scrolls-y')).toBe(false)
		tall = 400
		el.append(document.createElement('p'))
		await new Promise((r) => setTimeout(r))
		expect(el.hasAttribute('data-scrolls-y')).toBe(true)
		expect(el.hasAttribute('data-scrolls-x')).toBe(false)
		stop()
		expect(el.hasAttribute('data-scrolls-y')).toBe(false)
	})

	it('a box that only clips is never marked', () => {
		const el = document.createElement('div')
		el.style.overflowX = 'hidden'
		el.style.overflowY = 'hidden'
		Object.defineProperty(el, 'clientHeight', { value: 100 })
		Object.defineProperty(el, 'scrollHeight', { value: 400 })
		document.body.append(el)
		markScrolls()(el)
		expect(el.hasAttribute('data-scrolls-y')).toBe(false)
	})

	it('on touch, shuts an axis that is a pixel over, and opens it again once there is more to scroll', async () => {
		vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }))
		const el = document.createElement('div')
		el.style.overflowX = 'auto'
		el.style.overflowY = 'auto'
		let tall = 101
		Object.defineProperty(el, 'clientHeight', { value: 100 })
		Object.defineProperty(el, 'scrollHeight', { get: () => tall })
		Object.defineProperty(el, 'clientWidth', { value: 200 })
		Object.defineProperty(el, 'scrollWidth', { value: 900 })
		document.body.append(el)
		const change = async (to: number) => {
			tall = to
			el.append(document.createElement('p'))
			await new Promise((r) => setTimeout(r))
		}
		const stop = markScrolls()(el)
		expect([el.style.overflowX, el.style.overflowY]).toEqual(['auto', 'hidden'])
		await change(400)
		expect(el.style.overflowY).toBe('auto')
		expect(el.hasAttribute('data-scrolls-y')).toBe(true)
		await change(101)
		expect(el.style.overflowY).toBe('hidden')
		stop()
		expect(el.style.overflowY).toBe('auto')
		vi.unstubAllGlobals()
	})
})
