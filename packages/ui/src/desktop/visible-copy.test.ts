// The copy shows what the element shows, wherever it's scrolled to and however its rows are nested, and holds a screenful of it.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { visibleCopy } from './visible-copy'

const VIEW = 300
/** Blocks one under another: each as tall as its own `height` (in 64ths of a px, as browsers keep it), or what's in it. Worked out once for each thing drawn. */
let laid = new WeakMap<Element, Map<Element, { top: number; height: number }>>()
function boxOf(el: Element) {
	const root = el.closest('.all')!
	let boxes = laid.get(root)
	if (!boxes) {
		laid.set(root, (boxes = new Map()))
		const put = (e: Element, top: number): number => {
			let height = 0
			for (const c of e.children) height += put(c, top + height)
			height = e.classList.contains('body') ? VIEW : Math.floor(parseFloat((e as HTMLElement).style.height) * 64) / 64 || height || Number(e.getAttribute('h') ?? 0)
			boxes!.set(e, { top, height })
			return height
		}
		put(root, 0)
	}
	const box = boxes.get(el)!
	const scroller = el.parentElement?.closest('.body')
	return { top: box.top - (scroller?.scrollTop ?? 0), height: box.height }
}
beforeEach(() => {
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const { top, height } = boxOf(this)
		return { x: 0, y: top, left: 0, top, right: 200, bottom: top + height, width: 200, height, toJSON() {} }
	})
	vi.stubGlobal('getComputedStyle', (el: Element) => ({ height: `${+boxOf(el).height.toFixed(4)}px` }))
})
afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
	document.body.innerHTML = ''
})

let s = 9
const rnd = (n: number) => ((s = (s * 1664525 + 1013904223) >>> 0), Math.floor((s / 2 ** 32) * n))
let name = 0
const row = (): string => `<li id="r${name++}" h="${20 + rnd(480) / 64}"><b h="${20 + rnd(480) / 64}">Row</b></li>`
const list = (rows: number, depth = 0): string => {
	let out = ''
	while (rows > 0) {
		const inside = depth < 3 && !rnd(4) ? Math.min(rows, 1 + rnd(rows)) : 0
		out += inside ? `<li id="g${name++}"><b h="24">Group</b><ul>${list(inside, depth + 1)}</ul></li>` : row()
		rows -= inside || 1
	}
	return out
}
function draw(rows: number) {
	document.body.innerHTML = `<nav class="all"><header h="40"><button h="40">Menu</button></header><div class="body"><p h="12">Pages</p><ul>${list(rows)}</ul></div><footer h="30">Foot</footer></nav>`
	const nav = document.querySelector<HTMLElement>('nav')!
	return { nav, body: nav.querySelector<HTMLElement>('.body')! }
}
/** Each row on screen (whole or in part): what it is, where it is, and all of it. */
const seen = (root: HTMLElement) =>
	[...root.querySelectorAll('li, p, header, footer')].flatMap((el) => {
		const { top, bottom } = el.getBoundingClientRect()
		const inBody = !!el.closest('.body')
		if (inBody && (bottom <= 40 || top >= 40 + VIEW)) return []
		return [[el.id || el.tagName, top, bottom, el.querySelector('ul') ? '' : el.outerHTML]]
	})

it('shows what the element shows', () => {
	for (let i = 0; i < 120; i++) {
		const { nav, body } = draw(1 + rnd([4, 40, 200][i % 3]))
		const last = Math.max(0, [...body.children].reduce((sum, c) => sum + boxOf(c).height, 0) - VIEW)
		body.scrollTop = [0, rnd(last + 1), last][rnd(3)]
		const want = seen(nav)
		const page = document.body.innerHTML
		const { copy, place } = visibleCopy(nav, body)
		expect(document.body.innerHTML).toBe(page)
		nav.remove()
		document.body.append(copy)
		place()
		expect(seen(copy)).toEqual(want)
	}
})

it('holds a screenful of a long list, and all of one with nothing to scroll', () => {
	const held = (rows: number) => {
		const { nav, body } = draw(0)
		body.querySelector('ul')!.innerHTML = Array.from({ length: rows }, () => '<li h="30"><b h="30">Row</b></li>').join('')
		body.scrollTop = 200
		return visibleCopy(nav, body).copy.querySelectorAll('b').length
	}
	expect(held(5)).toBe(5)
	expect(held(2000)).toBe(held(200))
	expect(held(200)).toBeLessThan(40)
	const plain = document.createElement('div')
	plain.innerHTML = '<i>x</i>'
	expect(visibleCopy(plain, null).copy.outerHTML).toBe(plain.outerHTML)
})
