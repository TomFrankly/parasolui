// DockPane's `slide`: the pane and what the selector finds beside it move with transforms, and the
// row's own width changes once (at the start when it shuts, at the end when it opens) rather than
// every frame. Without `slide`, floating, filling or with reduced motion, nothing here applies.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import Fixture from './DockSlideFixture.test.svelte'
import { paneEasing } from '../motion/easing.svelte'
import { MOTION_ATTR } from '../motion/reduced'

const ROW = 1000
const PANE = 300
const COLUMN = 200

type Move = { el: Element; from: string; to: string; finish: () => void; cancelled: boolean }
let moves: Move[] = []
/** How far a slide that's been turned around had got (px). */
let shift = new WeakMap<Element, number>()
let rowWidth = ROW

const running = () => moves.filter((m) => !m.cancelled)
const moveOf = (el: Element) => running().find((m) => m.el === el)!
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

/** The width the pane takes from the row, as the browser lays it out: none while it lies over it. */
function taken(dock: HTMLElement): number {
	if (dock.dataset.slide === 'out' || dock.hasAttribute('data-over')) return 0
	return parseFloat(dock.querySelector<HTMLElement>('.parasol-dock-clip')!.style.width) || 0
}

const saved = { client: Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')!, offset: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!, rect: Element.prototype.getBoundingClientRect }

beforeEach(() => {
	moves = []
	shift = new WeakMap()
	rowWidth = ROW
	Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => rowWidth })
	Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => PANE })
	// The row laid out by hand: the column centered in the page, the pane's body against the row's end.
	Element.prototype.getBoundingClientRect = function (this: Element) {
		const dock = document.querySelector<HTMLElement>('.parasol-dock')
		const at = shift.get(this) ?? 0
		if (dock && this.classList.contains('column')) return new DOMRect((ROW - taken(dock) - COLUMN) / 2 + at, 0, COLUMN, 100)
		if (dock && this.classList.contains('parasol-dock-clip')) {
			const width = parseFloat((this as HTMLElement).style.width) || 0
			return new DOMRect(ROW - width, 0, width, 100)
		}
		if (dock && this.classList.contains('parasol-dock-body')) return new DOMRect(ROW - PANE + at, 0, PANE, 100)
		return new DOMRect(0, 0, 0, 0)
	}
	HTMLElement.prototype.animate = vi.fn(function (this: HTMLElement, frames: { transform: string[] }) {
		let finish = () => {}
		let fail = (_: unknown) => {}
		const finished = new Promise<void>((resolve, reject) => ((finish = resolve), (fail = reject)))
		const move: Move = { el: this, from: frames.transform[0], to: frames.transform[1], finish, cancelled: false }
		moves.push(move)
		return { finished, cancel: () => ((move.cancelled = true), fail(new Error('cancelled'))) } as unknown as Animation
	}) as unknown as HTMLElement['animate']
})

afterEach(() => {
	cleanup()
	Object.defineProperty(Element.prototype, 'clientWidth', saved.client)
	Object.defineProperty(HTMLElement.prototype, 'offsetWidth', saved.offset)
	Element.prototype.getBoundingClientRect = saved.rect
	delete (HTMLElement.prototype as { animate?: unknown }).animate
	document.documentElement.removeAttribute(MOTION_ATTR)
	vi.restoreAllMocks()
})

async function mount(init: { open: boolean; slide?: string; ease?: boolean; float?: boolean; side?: 'start' | 'end' }) {
	const onclosed = vi.fn()
	const onrefuse = vi.fn()
	const props = $state({ slide: '.column', ...init, onclosed, onrefuse })
	const { container } = render(Fixture, { props })
	flushSync()
	await frame()
	await frame()
	flushSync()
	onclosed.mockClear()
	const q = (s: string) => container.querySelector<HTMLElement>(s)!
	return { props, onclosed, onrefuse, dock: q('.parasol-dock'), clip: q('.parasol-dock-clip'), body: q('.parasol-dock-body'), column: q('.column') }
}
async function finish() {
	for (const m of running()) m.finish()
	await tick()
	await tick()
	flushSync()
	await tick()
}

describe('DockPane slide', () => {
	it('shutting: the row has its new width at once, and the pane and the column slide to it', async () => {
		const { props, dock, clip, body, column, onclosed } = await mount({ open: true })
		const expected = vi.spyOn(paneEasing, 'expect')
		props.open = false
		flushSync()
		expect(dock.dataset.slide).toBe('out')
		expect(taken(dock)).toBe(0)
		expect(clip.style.width, 'the pane keeps its width as it leaves').toBe(`${PANE}px`)
		expect(clip.inert, 'the keyboard leaves it at once').toBe(true)
		expect(moveOf(body)).toMatchObject({ from: 'translateX(0px)', to: `translateX(${PANE}px)` })
		// Centered in 700px, then in 1000px: 150px further along, so it starts 150px back.
		expect(moveOf(column)).toMatchObject({ from: 'translateX(-150px)', to: 'translateX(0px)' })
		expect(expected, 'nothing beside it waits for a width that is already there').not.toHaveBeenCalled()
		expect(onclosed).not.toHaveBeenCalled()
		await finish()
		expect(dock.dataset.slide).toBe('done')
		expect(clip.style.width).toBe('0px')
		expect(running()).toEqual([])
		expect(onclosed).toHaveBeenCalledTimes(1)
	})

	it('opening: the row keeps its width until the pane is there', async () => {
		const { props, dock, clip, body, column } = await mount({ open: false })
		props.open = true
		flushSync()
		expect(dock.dataset.slide).toBe('in')
		expect(taken(dock)).toBe(0)
		expect(clip.style.width).toBe(`${PANE}px`)
		expect(clip.inert).toBe(false)
		expect(moveOf(body)).toMatchObject({ from: `translateX(${PANE}px)`, to: 'translateX(0px)' })
		expect(moveOf(column)).toMatchObject({ from: 'translateX(0px)', to: 'translateX(-150px)' })
		await finish()
		expect(dock.hasAttribute('data-slide')).toBe(false)
		expect(dock.hasAttribute('data-over')).toBe(false)
		expect(taken(dock)).toBe(PANE)
		expect(running()).toEqual([])
	})

	it('turned around on the way, it starts from where it had got to and never says it closed', async () => {
		const { props, dock, body, column, onclosed } = await mount({ open: true })
		props.open = false
		flushSync()
		// Drawn a third of the way: 100px of the pane gone, the column still 100px back.
		shift.set(body, 100)
		shift.set(column, -100)
		const first = running()
		const seen = body.getBoundingClientRect().left
		props.open = true
		shift = new WeakMap([[body, 100], [column, -100]])
		// The old moves are cancelled before the new ones measure where things will be.
		for (const m of first) {
			const cancel = m.el
			Object.defineProperty(m, 'cancelled', { configurable: true, get: () => !shift.has(cancel), set: () => shift.delete(cancel) })
		}
		flushSync()
		expect(seen).toBe(ROW - PANE + 100)
		expect(dock.dataset.slide).toBe('in')
		expect(moves.at(-2)).toMatchObject({ el: body, from: 'translateX(100px)', to: 'translateX(0px)' })
		expect(moves.at(-1)).toMatchObject({ el: column, from: 'translateX(-100px)', to: 'translateX(-150px)' })
		await finish()
		expect(dock.hasAttribute('data-slide')).toBe(false)
		expect(onclosed).not.toHaveBeenCalled()
	})

	it('refused for want of room, it stays shut and nothing slides', async () => {
		rowWidth = 420
		const { props, dock, onrefuse } = await mount({ open: false })
		props.open = true
		flushSync()
		expect(onrefuse).toHaveBeenCalledTimes(1)
		expect(dock.hasAttribute('data-open')).toBe(false)
		expect(dock.hasAttribute('data-slide')).toBe(false)
		expect(moves).toEqual([])
	})

	it('taken away mid-slide, it leaves no move running', async () => {
		const { props } = await mount({ open: true })
		props.open = false
		flushSync()
		expect(running().length).toBe(2)
		cleanup()
		expect(running()).toEqual([])
	})

	it('told to open at once mid-slide, it ends the slide', async () => {
		const { props, dock, clip } = await mount({ open: true })
		props.open = false
		flushSync()
		props.ease = false
		props.open = true
		flushSync()
		expect(dock.hasAttribute('data-slide')).toBe(false)
		expect(clip.style.width).toBe(`${PANE}px`)
		expect(running()).toEqual([])
	})

	it.each([
		['without `slide`', { slide: undefined }],
		['with `ease={false}`', { ease: false }],
		['on the start side', { side: 'start' as const }],
		['with reduced motion', { reduced: true }],
		['floating', { float: true, narrow: true }],
	])('%s it opens and shuts as before', async (_, { reduced, narrow, ...init }: { reduced?: boolean; narrow?: boolean; slide?: string; ease?: boolean; side?: 'start'; float?: boolean }) => {
		if (reduced) document.documentElement.setAttribute(MOTION_ATTR, 'reduced')
		if (narrow) rowWidth = 420
		const { props, dock, clip } = await mount({ open: true, ...init })
		props.open = false
		flushSync()
		expect(dock.hasAttribute('data-slide')).toBe(false)
		expect(clip.style.width).toBe('0px')
		props.open = true
		flushSync()
		expect(dock.hasAttribute('data-slide')).toBe(false)
		expect(clip.style.width).toBe(`${PANE}px`)
		expect(moves).toEqual([])
	})
})
