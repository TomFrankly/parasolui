// keepInPlace: a row stays at its height while a page opens or closes beside the list, until you go
// somewhere else. Holding ↓ right after closing a page used to snap the list back to the closed row.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { keepInPlace } from './anchor'

const ROW = 40
let frames: FrameRequestCallback[] = []
let resized = () => {}
let now = 0
beforeEach(() => {
	frames = []
	now = 0
	vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f))
	vi.stubGlobal('cancelAnimationFrame', (n: number) => void (frames[n - 1] = () => {}))
	vi.stubGlobal('ResizeObserver', class {
		constructor(f: () => void) {
			resized = f
		}
		observe() {}
		disconnect() {}
	})
	vi.spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
	document.body.innerHTML = ''
})

/** A list of 100 rows, 400px of it on the screen; `pane` is a page open beside it, which wraps every row to twice its height. */
function list() {
	const sc = document.body.appendChild(document.createElement('div'))
	let pane = true
	const tall = () => (pane ? 2 * ROW : ROW)
	Object.defineProperties(sc, { clientWidth: { get: () => (pane ? 500 : 900) }, clientHeight: { value: 400 } })
	sc.getBoundingClientRect = () => new DOMRect(0, 0, 900, 400)
	const rows = Array.from({ length: 100 }, (_, i) => {
		const el = sc.appendChild(document.createElement('div'))
		el.dataset.rowId = `r${i}`
		el.getBoundingClientRect = () => new DOMRect(0, i * tall() - sc.scrollTop, 900, tall())
		return el
	})
	const select = (i: number) => rows.forEach((el, k) => el.setAttribute('aria-selected', String(k === i)))
	const leave = keepInPlace({ id: () => null, find: (id) => rows[Number(id.slice(1))] })(sc)
	return { sc, rows, select, leave, close: () => ((pane = false), resized()) }
}
const frame = () => {
	now += 16
	const due = frames
	frames = []
	for (const f of due) f(now)
}
const press = (sc: HTMLElement, key: string) => sc.dispatchEvent(new KeyboardEvent('keydown', { key }))

it('holds the row at its height while the page beside it closes', () => {
	const { sc, select, close } = list()
	select(20)
	sc.scrollTop = 20 * 2 * ROW - 100
	sc.dispatchEvent(new Event('scroll'))
	close()
	expect(sc.scrollTop).toBe(20 * ROW - 100)
	sc.scrollTop += 30
	frame()
	expect(sc.scrollTop).toBe(20 * ROW - 100)
})

for (const key of ['ArrowDown', 'PageDown', 'End'])
	it(`lets ${key} move the list while it still settles`, () => {
		const { sc, select, close } = list()
		select(20)
		sc.scrollTop = 20 * 2 * ROW - 100
		sc.dispatchEvent(new Event('scroll'))
		close()
		frame()
		press(sc, key)
		select(60)
		sc.scrollTop = 60 * ROW - 360
		sc.dispatchEvent(new Event('scroll'))
		for (let i = 0; i < 30; i++) frame()
		expect(sc.scrollTop).toBe(60 * ROW - 360)
	})
