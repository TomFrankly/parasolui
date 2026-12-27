// Focus fit (focus-fit.ts): a ring a clipping ancestor would cut off is drawn inside. jsdom has
// no layout, so the rects, sizes and the ring's computed outline are stubbed per element.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FOCUS_FIT_ATTR, FOCUS_SOURCE_ATTR, clippingAncestors, cuts, easesRing, fitFocusRing, installFocusFit, layoutIsMoving, ringReach } from './focus-fit'

type Geo = { left: number; top: number; width: number; height: number; style?: Partial<CSSStyleDeclaration> }
const geo = new Map<Element, Geo>()

function place(el: HTMLElement, g: Geo) {
	geo.set(el, g)
	el.getBoundingClientRect = () =>
		({ left: g.left, top: g.top, right: g.left + g.width, bottom: g.top + g.height, width: g.width, height: g.height, x: g.left, y: g.top, toJSON() {} }) as DOMRect
	Object.defineProperty(el, 'offsetWidth', { configurable: true, get: () => g.width })
	Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => g.width })
	Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => g.height })
}

const realStyle = window.getComputedStyle.bind(window)
vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
	const base = realStyle(el, pseudo)
	const extra = geo.get(el)?.style ?? {}
	return new Proxy(base, {
		get: (target, key) => (key in extra ? (extra as Record<string | symbol, unknown>)[key] : Reflect.get(target, key)),
	})
})

const RING = { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '1px' }

function setup(button: Geo) {
	document.body.innerHTML = '<div id="clip"><span id="mid"><button id="b">Add file</button></span></div>'
	const clip = document.getElementById('clip')!
	const b = document.getElementById('b')!
	place(clip, { left: 100, top: 100, width: 200, height: 40, style: { overflowX: 'hidden', overflowY: 'hidden' } })
	place(b, { ...button, style: { ...RING, ...button.style } })
	return { clip, b }
}

afterEach(() => {
	document.body.innerHTML = ''
	geo.clear()
})

describe('ringReach', () => {
	it('is the width plus the offset, never below 0, and 0 without a ring', () => {
		expect(ringReach({ outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '1px' } as CSSStyleDeclaration)).toBe(3)
		expect(ringReach({ outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px' } as CSSStyleDeclaration)).toBe(0)
		expect(ringReach({ outlineStyle: 'none', outlineWidth: '3px', outlineOffset: '0px' } as CSSStyleDeclaration)).toBe(0)
	})
})

describe('cuts', () => {
	const box = { left: 0, top: 0, right: 100, bottom: 100 }
	it('is true when the element touches a side and its ring crosses it', () => {
		expect(cuts({ left: 0, top: 40, right: 50, bottom: 60 }, box, 3)).toBe(true)
		expect(cuts({ left: 40, top: 98, right: 60, bottom: 100 }, box, 3)).toBe(true)
	})
	it('is false with room for the ring', () => {
		expect(cuts({ left: 10, top: 10, right: 90, bottom: 90 }, box, 3)).toBe(false)
	})
	it('is false for an element outside the box (scrolled away) on that side', () => {
		expect(cuts({ left: -20, top: 40, right: 50, bottom: 60 }, box, 3)).toBe(false)
		expect(cuts({ left: 200, top: 40, right: 250, bottom: 60 }, box, 3)).toBe(false)
	})
})

describe('fitFocusRing', () => {
	it('marks a control flush with a clipping edge, so its ring is drawn inside', () => {
		const { clip, b } = setup({ left: 100, top: 108, width: 80, height: 24 })
		expect(clippingAncestors(b, 3)).toEqual([clip])
		expect(fitFocusRing(b)).toBe(b)
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(true)
	})
	it('leaves a control with room for its ring alone', () => {
		const { b } = setup({ left: 120, top: 108, width: 80, height: 24 })
		expect(fitFocusRing(b)).toBe(null)
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(false)
	})
	it('scales the ring with the element (a popup at 125%)', () => {
		// 2px from the edge on screen: room for a 3px ring at 50%, not at 125%.
		const { b } = setup({ left: 102, top: 108, width: 100, height: 24 })
		Object.defineProperty(b, 'offsetWidth', { configurable: true, get: () => 200 })
		expect(fitFocusRing(b)).toBe(null)
		Object.defineProperty(b, 'offsetWidth', { configurable: true, get: () => 80 })
		expect(fitFocusRing(b)).toBe(b)
	})
	it('ignores an ancestor between an absolute element and its containing block', () => {
		document.body.innerHTML = '<div id="cb"><div id="clip"><button id="b">x</button></div></div>'
		const cb = document.getElementById('cb')!
		const clip = document.getElementById('clip')!
		const b = document.getElementById('b')!
		place(cb, { left: 0, top: 0, width: 500, height: 500, style: { position: 'relative' } })
		place(clip, { left: 100, top: 100, width: 200, height: 40, style: { overflowX: 'hidden', overflowY: 'hidden' } })
		place(b, { left: 100, top: 108, width: 80, height: 24, style: { ...RING, position: 'absolute' } })
		expect(clippingAncestors(b, 3)).toEqual([])
	})
	it("doesn't touch the transition of a surface whose transitions miss the ring", () => {
		// A menu takes focus as it opens; `transition: none` here cancelled its open transition.
		const { b } = setup({ left: 100, top: 108, width: 80, height: 24, style: { transitionProperty: 'opacity, scale, translate', transitionDuration: '0.15s' } })
		const writes: string[] = []
		const style = b.style
		const set = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'transition')?.set
		Object.defineProperty(style, 'transition', { configurable: true, get: () => '', set: (v: string) => { writes.push(v); set?.call(style, v) } })
		fitFocusRing(b)
		expect(writes).toEqual([])
	})
	it('still holds transitions that would ease the ring while it measures', () => {
		expect(easesRing({ transitionProperty: 'all', transitionDuration: '0.15s' })).toBe(true)
		expect(easesRing({ transitionProperty: 'color, outline-offset', transitionDuration: '0s, 0.1s' })).toBe(true)
		expect(easesRing({ transitionProperty: 'opacity, scale, translate', transitionDuration: '0.15s' })).toBe(false)
		expect(easesRing({ transitionProperty: 'all', transitionDuration: '0s' })).toBe(false)
		expect(easesRing({ transitionProperty: 'none', transitionDuration: '0s' })).toBe(false)
	})
	it('puts the mark on a .parasol-focus-within wrapper when its editor takes focus', () => {
		document.body.innerHTML = '<div id="clip"><div id="w" class="parasol-focus-within"><div id="pm" contenteditable="true"></div></div></div>'
		const clip = document.getElementById('clip')!
		const w = document.getElementById('w')!
		place(clip, { left: 0, top: 0, width: 300, height: 100, style: { overflowX: 'hidden', overflowY: 'hidden' } })
		place(w, { left: 0, top: 10, width: 200, height: 40, style: RING })
		expect(fitFocusRing(document.getElementById('pm')!)).toBe(w)
		expect(w.hasAttribute(FOCUS_FIT_ATTR)).toBe(true)
	})
})

describe('installFocusFit', () => {
	it('marks on focus and clears on blur', () => {
		const uninstall = installFocusFit(document)
		const { b } = setup({ left: 100, top: 108, width: 80, height: 24 })
		document.body.insertAdjacentHTML('beforeend', '<button id="other">o</button>')
		b.focus()
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(true)
		document.getElementById('other')!.focus()
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(false)
		uninstall()
	})

	it('measures again after the layout settles (a section that grows in) and on resize', async () => {
		const uninstall = installFocusFit(document)
		// First frame: the options' section has no height yet, so the button is outside its clip.
		const { clip, b } = setup({ left: 100, top: 108, width: 80, height: 24 })
		place(clip, { left: 100, top: 300, width: 200, height: 0, style: { overflowX: 'hidden', overflowY: 'hidden' } })
		b.focus()
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(false)
		// The section has grown by the next frame; nothing animates in jsdom, so one frame is it.
		place(clip, { left: 100, top: 100, width: 200, height: 40, style: { overflowX: 'hidden', overflowY: 'hidden' } })
		await new Promise((r) => requestAnimationFrame(() => r(null)))
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(true)
		// A resize that moves the clip away clears it again.
		place(clip, { left: 0, top: 0, width: 600, height: 600, style: { overflowX: 'hidden', overflowY: 'hidden' } })
		window.dispatchEvent(new Event('resize'))
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(false)
		uninstall()
	})
})

describe('layoutIsMoving', () => {
	it('is false where the browser has no Web Animations (jsdom)', () => {
		document.body.innerHTML = '<div><button id="b">b</button></div>'
		expect(layoutIsMoving(document.getElementById('b')!, document.querySelector('div'))).toBe(false)
	})
	it('asks the control and its ancestors up to the outermost that clips it, never the page', () => {
		document.body.innerHTML = '<main><div id="clip"><span id="mid"><button id="b">b</button></span></div></main>'
		const running = { playState: 'running', pending: false, effect: { getComputedTiming: () => ({ endTime: 150 }) } } as unknown as Animation
		const [clip, mid, b] = ['clip', 'mid', 'b'].map((id) => document.getElementById(id)!)
		const asked: Element[] = []
		let moving: Element | null = null
		for (const el of [document.querySelector('main')!, clip, mid, b]) el.getAnimations = () => (asked.push(el), el === moving ? [running] : [])
		expect(layoutIsMoving(b, clip)).toBe(false)
		expect(asked).toEqual([b, mid, clip])
		for (moving of [b, mid, clip]) expect(layoutIsMoving(b, clip)).toBe(true)
		moving = document.querySelector('main')!
		expect(layoutIsMoving(b, clip)).toBe(false)
		expect(layoutIsMoving(b, null)).toBe(false)
	})
})

describe('focus that shows no ring', () => {
	const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
	/** A button whose ring a clip cuts, which shows its ring only once `keys` is on, as after a click. */
	function pointed() {
		const { b } = setup({ left: 100, top: 108, width: 80, height: 24 })
		const real = b.matches.bind(b)
		const state = { keys: false }
		b.matches = (s: string) => (s === ':focus-visible' ? state.keys : real(s))
		Object.defineProperty(geo.get(b)!.style!, 'outlineStyle', { get: () => (state.keys && document.documentElement.getAttribute(FOCUS_SOURCE_ATTR) !== 'pointer' ? 'solid' : 'none') })
		const style = vi.mocked(window.getComputedStyle)
		style.mockClear()
		return { b, state, reads: () => style.mock.calls.length }
	}

	it('is never measured', async () => {
		const uninstall = installFocusFit(document)
		const { b, reads } = pointed()
		document.dispatchEvent(new MouseEvent('mousedown'))
		b.focus()
		await frame()
		await frame()
		expect(reads()).toBe(0)
		uninstall()
	})
	it('is fitted when a key turns its ring on, and once', async () => {
		const uninstall = installFocusFit(document)
		const { b, state, reads } = pointed()
		document.dispatchEvent(new MouseEvent('mousedown'))
		b.focus()
		await frame()
		state.keys = true
		b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(true)
		await frame()
		const measured = reads()
		b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
		await frame()
		expect(reads()).toBe(measured)
		uninstall()
	})
	it('is fitted by the next frame when a Tab turns its ring on and stays there', async () => {
		const uninstall = installFocusFit(document)
		const { b, state } = pointed()
		document.dispatchEvent(new MouseEvent('mousedown'))
		b.focus()
		state.keys = true
		b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
		await frame()
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(true)
		uninstall()
	})
	it('stays unmeasured after a key a list or shortcut takes', async () => {
		const uninstall = installFocusFit(document)
		const { b, state, reads } = pointed()
		document.dispatchEvent(new MouseEvent('mousedown'))
		b.focus()
		state.keys = true
		b.addEventListener('keydown', (e) => e.preventDefault())
		b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
		await frame()
		await frame()
		expect(reads()).toBe(0)
		uninstall()
	})
})

describe('focus source', () => {
	it('is keyboard after a Tab, pointer after a press, and typing changes nothing', () => {
		const uninstall = installFocusFit(document)
		const root = document.documentElement
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBeNull()
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('keyboard')
		document.dispatchEvent(new MouseEvent('mousedown'))
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('pointer')
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('pointer')
		uninstall()
		expect(root.hasAttribute(FOCUS_SOURCE_ATTR)).toBe(false)
	})
	it('is written once per key: not at all for one a menu, list or shortcut takes', async () => {
		const uninstall = installFocusFit(document)
		const root = document.documentElement
		document.body.innerHTML = '<div role="menu"><div role="menuitem" tabindex="-1" id="one">1</div><div role="menuitem" tabindex="-1" id="two">2</div></div><button id="b">b</button>'
		const [one, two, b] = ['one', 'two', 'b'].map((id) => document.getElementById(id)!)
		const seen: (string | null)[] = []
		const watch = new MutationObserver((list) => seen.push(...list.map((m) => m.oldValue)))
		watch.observe(root, { attributes: true, attributeFilter: [FOCUS_SOURCE_ATTR], attributeOldValue: true })
		const writes = () => (watch.takeRecords().forEach((m) => seen.push(m.oldValue)), seen.splice(0).length)
		const key = (el: Element, key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
		document.dispatchEvent(new MouseEvent('mousedown'))
		one.focus()
		expect(writes()).toBe(1)
		// A menu: the arrow moves the focus and is taken.
		const move = (e: Event) => (e.preventDefault(), two.focus())
		one.addEventListener('keydown', move)
		key(one, 'ArrowDown')
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('pointer')
		expect(document.activeElement).toBe(two)
		expect(writes()).toBe(0)
		// One whose propagation stops still counts, before the next paint.
		b.addEventListener('keydown', (e) => e.stopPropagation())
		key(b, 'Enter')
		await new Promise((r) => requestAnimationFrame(r))
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('keyboard')
		expect(writes()).toBe(1)
		// A press during the wait wins over the key before it.
		document.dispatchEvent(new MouseEvent('mousedown'))
		key(b, 'Enter')
		document.dispatchEvent(new MouseEvent('mousedown'))
		await new Promise((r) => setTimeout(r, 20))
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('pointer')
		watch.disconnect()
		uninstall()
		document.body.innerHTML = ''
	})
	it('a key that moves the focus and is not taken fits the ring of what it focused', () => {
		const uninstall = installFocusFit(document)
		const { b } = setup({ left: 100, top: 108, width: 80, height: 24 })
		// The ring shows only while the keyboard drives, as app.css has it.
		Object.defineProperty(geo.get(b)!.style!, 'outlineStyle', { get: () => (document.documentElement.getAttribute(FOCUS_SOURCE_ATTR) === 'pointer' ? 'none' : 'solid') })
		document.dispatchEvent(new MouseEvent('mousedown'))
		const from = document.body.appendChild(document.createElement('button'))
		from.focus()
		from.addEventListener('keydown', () => b.focus())
		from.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
		expect(b.hasAttribute(FOCUS_FIT_ATTR)).toBe(true)
		uninstall()
	})
	it('stays pointer when an app shortcut takes Space or Enter, before or after it hears the key', () => {
		const uninstall = installFocusFit(document)
		const root = document.documentElement
		document.body.innerHTML = '<button id="b">b</button>'
		const button = document.getElementById('b')!
		document.dispatchEvent(new MouseEvent('mousedown'))
		// Taken in the window's capture phase (handleKeyFirst), before focus-fit hears it.
		const first = (e: KeyboardEvent) => e.preventDefault()
		window.addEventListener('keydown', first, true)
		button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }))
		window.removeEventListener('keydown', first, true)
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('pointer')
		// Taken in the bubble phase, after.
		const later = (e: KeyboardEvent) => e.preventDefault()
		window.addEventListener('keydown', later)
		button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
		window.removeEventListener('keydown', later)
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('pointer')
		// Nobody takes it: the key acts on the button, and the keyboard is driving.
		button.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }))
		expect(root.getAttribute(FOCUS_SOURCE_ATTR)).toBe('keyboard')
		uninstall()
		document.body.innerHTML = ''
	})
})
