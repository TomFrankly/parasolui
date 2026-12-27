import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchOwnMain } from './own-main'

let stops: (() => void)[] = []
let frames: (() => void)[] = []
const frame = () => frames.splice(0).forEach((f) => f())
function watch(area: HTMLElement, how = watchOwnMain) {
	vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f))
	vi.stubGlobal('cancelAnimationFrame', () => {})
	const said: boolean[] = []
	stops.push(how(area, (own) => said.push(own)))
	return said
}
afterEach(() => {
	stops.forEach((stop) => stop())
	stops = []
	frames = []
	vi.unstubAllGlobals()
	document.body.replaceChildren()
})

/** The plain way: a look over the whole area at the frame after any node comes or goes. */
function lookOver(area: HTMLElement, said: (own: boolean) => void) {
	let frame = 0
	const check = () => {
		frame = 0
		said(!!area.querySelector('main, [role="main"]'))
	}
	check()
	const changed = new MutationObserver(() => (frame ||= requestAnimationFrame(check)))
	changed.observe(area, { childList: true, subtree: true })
	return () => changed.disconnect()
}

describe('watchOwnMain', () => {
	it('says what a look over the whole area would, at the same frames', async () => {
		let s = 11
		const rnd = (n: number) => ((s = (s * 1664525 + 1013904223) >>> 0), Math.floor((s / 2 ** 32) * n))
		const area = document.body.appendChild(document.createElement('div'))
		const made = (deep = 0): HTMLElement => {
			const el = document.createElement(rnd(12) ? 'div' : 'main')
			if (!rnd(12)) el.setAttribute('role', rnd(2) ? 'main' : 'list')
			for (let i = rnd(3); i > 0 && deep < 3; i--) el.append(made(deep + 1), 'text')
			return el
		}
		const said = watch(area)
		const plain = watch(area, lookOver)
		for (let step = 0; step < 1500; step++) {
			for (let i = rnd(4); i >= 0; i--) {
				const all = [...area.querySelectorAll('*')]
				const at = all[rnd(all.length)]
				const what = rnd(6)
				if (all.length > 80) area.replaceChildren()
				else if (what < 2 || !at) (at && rnd(2) ? at : area).append(made())
				else if (what === 2) at.remove()
				else if (what === 3) at.replaceChildren()
				else if (what === 4) area.prepend(at)
				else at.setAttribute('role', rnd(2) ? 'main' : 'list')
			}
			await Promise.resolve()
			if (rnd(3)) frame()
			expect(said).toEqual(plain)
		}
		expect(plain.filter(Boolean).length).toBeGreaterThan(50)
		expect(plain.filter((own) => !own).length).toBeGreaterThan(50)
	})

	it('looks at what came, not at the whole area', async () => {
		const area = document.body.appendChild(document.createElement('div'))
		area.append(...Array.from({ length: 500 }, () => document.createElement('p')))
		watch(area)
		const over = vi.spyOn(area, 'querySelector')
		for (let i = 0; i < 20; i++) {
			area.append(document.createElement('p'))
			area.firstChild!.remove()
			await Promise.resolve()
			frame()
		}
		expect(over).not.toHaveBeenCalled()
	})
})
