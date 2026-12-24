// What a long Combobox draws, against the plain way: every option, each at its place.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { createRawSnippet, tick } from 'svelte'
import Combobox from './combobox.svelte'
import { LONG, partsOf, widestLabels } from './long-list'
import { setKitHost } from '../../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })

let seed = 3
const rnd = (n: number) => ((seed = (seed * 48271) % 2147483647), seed % n)

it('draws the options near the scroll position and the highlighted one, with gaps as tall as the rest', () => {
	for (let run = 0; run < 3000; run++) {
		const count = rnd(400)
		const rowH = [24, 28, 27.984375, 33.5][rnd(4)]
		const top = rnd(3) ? rnd(9000) : 0
		const from = rnd(12000)
		const near = { from, to: from + rnd(1500) }
		const pinned = rnd(3) ? -1 : rnd(count + 1) - 1
		const { parts, gaps } = partsOf(count, top, rowH, near, pinned)
		let at = 0
		const drawn: number[] = []
		for (const part of parts) {
			if (part < 0) at += gaps[-part - 1]
			else {
				expect(Math.abs(at - part * rowH)).toBeLessThan(0.001)
				drawn.push(part)
				at += rowH
			}
		}
		expect(Math.abs(at - count * rowH)).toBeLessThan(0.001)
		const plain = Array.from({ length: count }, (_, i) => i).filter((i) => i === pinned || (top + (i + 1) * rowH > near.from && top + i * rowH < near.to))
		expect(drawn).toEqual(plain)
		expect(gaps.length).toBeLessThanOrEqual(3)
	}
})

it('finds the widest labels, whatever their characters', () => {
	const chars = [...'iIlWMm .,aAVTo\t\n', 'é', '日', '👩‍👩‍👧', 'ع', '\u0301']
	const width = (c: string) => 2 + (c.codePointAt(0)! % 17)
	const measure = (text: string) => [...text].reduce((w, c) => w + width(c), 0) + (text.includes('AV') ? -1.5 : 0) + (text.includes('To') ? 0.4 : 0)
	for (let run = 0; run < 400; run++) {
		const labels = Array.from({ length: rnd(300) }, () => Array.from({ length: rnd(20) }, () => chars[rnd(chars.length)]).join(''))
		// A run of white space is drawn as one space, and none at the ends.
		const drawn = labels.map((l) => l.replace(/\s+/g, ' ').trim())
		const plain = drawn.map(measure).sort((a, b) => b - a).slice(0, 4)
		expect(widestLabels(labels, measure).map((at) => measure(drawn[at]))).toEqual(plain)
	}
})

describe('the list', () => {
	afterEach(cleanup)
	const settle = async () => {
		for (let i = 0; i < 4; i++) {
			await tick()
			await new Promise((r) => setTimeout(r, 20))
		}
	}
	const rows = (count: number, headers = 0) => Array.from({ length: count }, (_, i) => (headers && i % headers === 0 ? `# ${i}` : `Option ${i}`))
	const show = async (props: Record<string, unknown>) => {
		const view = render(Combobox, { open: true, search: true, header: (o: string) => o.startsWith('#'), key: (o: string) => o, label: (o: string) => o, onSelect: () => {}, ...props } as never)
		await settle()
		return view
	}
	const options = () => [...document.querySelectorAll<HTMLElement>('[role=option]')]
	const input = () => document.querySelector<HTMLInputElement>('input[role=combobox]')!
	const active = () => document.getElementById(input().getAttribute('aria-activedescendant')!)

	it('says which option each is, counted through the sections as a browser does in a whole list', async () => {
		await show({ items: rows(1000, 100) })
		expect(options().length).toBeLessThan(LONG)
		// The last one too, sections away.
		await fireEvent.keyDown(input(), { key: 'ArrowUp' })
		await settle()
		expect(active()?.getAttribute('aria-posinset')).toBe('990')
		for (const option of options()) {
			const i = Number(option.textContent!.trim().split(' ')[1])
			expect(option.ariaSetSize ?? option.getAttribute('aria-setsize')).toBe('990')
			expect(option.getAttribute('aria-posinset')).toBe(String(i - Math.floor(i / 100)))
			expect(option.closest('[role=group]')!.querySelector('[role=presentation]')!.textContent).toBe(`# ${i - (i % 100)}`)
		}
	})

	it('draws the highlighted option wherever the keys take it', async () => {
		await show({ items: rows(1000, 100) })
		const go = async (key: string, text: string) => {
			await fireEvent.keyDown(input(), { key })
			await settle()
			expect(active()?.textContent?.trim()).toBe(text)
			expect(document.querySelectorAll('[data-highlighted]')).toHaveLength(1)
		}
		await go('ArrowDown', 'Option 2')
		await go('ArrowUp', 'Option 1')
		await go('ArrowUp', 'Option 999')
		await go('ArrowUp', 'Option 998')
	})

	it('draws the options it is scrolled to, and only those', async () => {
		await show({ items: rows(5000) })
		const list = document.querySelector<HTMLElement>('[role=listbox]')!
		list.scrollTop = 28 * 3000
		await fireEvent.scroll(list)
		await settle()
		const drawn = options().map((o) => o.textContent!.trim())
		expect(drawn).toContain('Option 3000')
		// The first is still the highlighted one, so it's still drawn.
		expect(drawn[0]).toBe('Option 0')
		expect(drawn).not.toContain('Option 200')
		expect(drawn.length).toBeLessThan(LONG)
	})

	it('draws every option up to its limit, and with rows an app draws itself', async () => {
		await show({ items: rows(LONG) })
		expect(options()).toHaveLength(LONG)
		expect(document.querySelector('[aria-setsize]')).toBeNull()
		cleanup()
		await show({ items: rows(LONG + 50), item: createRawSnippet((row: () => string) => ({ render: () => `<b>${row()}</b>` })) })
		expect(options()).toHaveLength(LONG + 50)
		expect(document.querySelector('[aria-setsize]')).toBeNull()
	})

	it('draws a part of an app’s own rows when they are even, and gives the ones that hold the width no name', async () => {
		const item = createRawSnippet((row: () => string) => ({ render: () => `<b id="own-${row()}" data-testid="row">${row()}</b>` }))
		await show({ items: rows(1000), item, evenRows: true })
		expect(options().length).toBeLessThan(LONG)
		expect(document.querySelectorAll('[data-testid=row]')).toHaveLength(options().length)
		const held = document.querySelectorAll('[aria-hidden=true] b')
		expect(held.length).toBeGreaterThan(0)
		for (const b of held) expect(b.id + (b.getAttribute('data-testid') ?? '')).toBe('')
	})

	it('never asks an app to draw a header, nor names a row that holds the width once it’s another', async () => {
		const asked: string[] = []
		const item = createRawSnippet((row: () => string) => ({
			render: () => (asked.push(row()), `<b></b>`),
			setup: (b: Element) => {
				$effect.pre(() => {
					b.setAttribute('data-testid', 'row')
					b.textContent = row()
				})
			},
		}))
		const view = await show({ items: rows(1000, 100), item, evenRows: true })
		expect(asked.filter((a) => a.startsWith('#'))).toEqual([])
		await view.rerender({ items: rows(1000, 100).reverse() } as never)
		await settle()
		expect(document.querySelectorAll('[data-testid=row]')).toHaveLength(options().length)
	})

	it('takes another list whose labels are looked up by id, open or closed', async () => {
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ measureText: (t: string) => ({ width: t.length }) } as never)
		const names = new Map<string, string>()
		const list = (kind: string) => {
			names.clear()
			return Array.from({ length: 300 }, (_, i) => (names.set(`${kind}${i}`, `${kind} ${i}`), `${kind}${i}`))
		}
		const label = (id: string) => names.get(id)!.toUpperCase()
		const view = await show({ items: list('a'), label, header: () => false })
		for (const open of [true, false]) {
			await view.rerender({ open } as never)
			await settle()
			await view.rerender({ items: list(open ? 'b' : 'c') } as never)
			await settle()
			await view.rerender({ open: true } as never)
			await settle()
			expect(options()[0].textContent!.trim()).toBe(open ? 'B 0' : 'C 0')
		}
		vi.restoreAllMocks()
	})
})
