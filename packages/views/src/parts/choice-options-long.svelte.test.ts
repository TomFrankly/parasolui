// Edit property with more options than it draws: each line drawn is the one a plain list would have
// at that place, through scrolling, renaming, deleting and adding, and a line that had the focus stays.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import PropertyEditor from './PropertyEditor.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { ViewModel } from '../view-model.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
vi.setConfig({ testTimeout: 30_000 })
afterEach(cleanup)

/** The same numbers each run. */
function random(seed: number) {
	let x = seed
	return (m: number) => ((x = (x * 48271) % 2147483647), x % m)
}
function open(n: number, r: (m: number) => number, scrolls = true) {
	const fields: Field[] = [
		{ id: 'name', name: 'Name', type: 'text', primary: true },
		{ id: 'tags', name: 'Tags', type: 'multi', optionGroups: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], options: Array.from({ length: n }, (_, i) => ({ id: `o${i}`, label: `Option ${i}`, ...(r(3) ? { group: ['a', 'b', 'gone'][r(3)] } : {}) })) },
	]
	const s = new MemorySource(fields, [{ id: 'a', values: { name: 'A' } }])
	const view = $state(makeView(s.fields, { kind: 'table' }))
	const scroller = document.body.appendChild(document.createElement('div'))
	if (scrolls) scroller.style.overflowY = 'auto'
	render(PropertyEditor, { target: scroller, props: { vm: new ViewModel(s, view), field: 'tags' } })
	return { scroller, field: () => s.fields.find((f) => f.id === 'tags')! }
}
const settle = async () => {
	flushSync()
	await tick()
	flushSync()
}

/** Every line and where it starts, px: a line is 28 tall with 2 after it, a heading has 8 more above. */
function plain(f: Field) {
	const groups = f.optionGroups!
	const at = new Map<string, number>()
	let y = 0
	const line = (id: string, above = 0) => (at.set(id, y + above), (y += 30 + above))
	const known = new Set(groups.map((g) => g.id))
	for (const o of f.options!) if (!known.has(o.group!)) line(o.id)
	for (const g of groups) {
		line(`#${g.id}`, 8)
		for (const o of f.options!) if (o.group === g.id) line(o.id)
	}
	return { at, height: y }
}
/** The lines drawn and where each starts, by the heights of the ones and the gaps before it. */
function drawn() {
	const at = new Map<string, number>()
	let y = 0
	for (const el of screen.getByTestId('prop-options').children as Iterable<HTMLElement>) {
		if (el.tagName === 'BUTTON') break
		if (el.ariaHidden) y += parseFloat(el.style.height) + 2
		else if (el.dataset.groupRow) at.set(`#${el.dataset.groupRow}`, y + 8), (y += 38)
		else at.set(el.dataset.optionRow!, y), (y += 30)
	}
	return { at, height: y }
}

describe('Edit property with a long list of options', () => {
	it('draws the lines near the screen, each where a plain list has it', async () => {
		for (let seed = 1; seed <= 3; seed++) {
			const r = random(seed)
			const { scroller, field } = open([160, 400, 1000][seed - 1], r)
			const had: string[] = []
			for (let step = 0; step < 10; step++) {
				const rows = screen.getAllByTestId('option-row')
				const id = rows[r(rows.length)].dataset.optionRow!
				const act = r(5)
				if (act < 2) {
					scroller.scrollTop = r(plain(field()).height)
					await fireEvent.scroll(scroller)
				} else if (act === 2) {
					screen.getByTestId(`option-pill-${id}`).focus()
					had.push(id)
				} else if (act === 3) {
					await fireEvent.dblClick(screen.getByTestId(`option-pill-${id}`))
					const name = await screen.findByTestId('option-rename')
					await fireEvent.input(name, { target: { value: `Named ${step}` } })
					await fireEvent.keyDown(name, { key: 'Enter' })
					had.push(id)
					expect(field().options!.find((o) => o.id === id)!.label).toBe(`Named ${step}`)
				} else {
					await fireEvent.click(screen.getByTestId('group-add'))
					await fireEvent.keyDown(await screen.findByTestId('option-rename'), { key: 'Escape' })
				}
				await settle()
				const all = plain(field())
				const got = drawn()
				expect([...got.at]).toEqual([...all.at].filter(([k]) => got.at.has(k)))
				expect(got.height).toBe(all.height)
				expect(got.at.size).toBeLessThan(120)
				for (const id of had) expect(got.at.has(id)).toBe(true)
			}
			cleanup()
			scroller.remove()
		}
	})

	it('draws every line of a list nothing scrolls, and of a short one', async () => {
		for (const [n, scrolls] of [[155, false], [145, true]] as const) {
			const { scroller, field } = open(n, random(n), scrolls)
			await settle()
			expect([...drawn().at]).toEqual([...plain(field()).at])
			cleanup()
			scroller.remove()
		}
	})

	it('has the browser choose again which line it holds still once a jump has drawn new ones', async () => {
		const { scroller } = open(500, random(3))
		await settle()
		const set: string[] = []
		Object.defineProperty(screen.getByTestId('prop-options').style, 'overflowAnchor', { set: (v: string) => void set.push(v) })
		const frames: FrameRequestCallback[] = []
		const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => frames.push(fn))
		const frame = () => frames.splice(0).forEach((fn) => fn(0))
		const scroll = async (top: number) => {
			scroller.scrollTop = top
			await fireEvent.scroll(scroller)
			await settle()
		}
		await scroll(6000)
		frame()
		// Not before the new lines are laid out.
		expect(set).toEqual([])
		frame()
		expect(set).toEqual(['none', ''])
		// The line held is still drawn: nothing to choose again.
		await scroll(6100)
		frame()
		frame()
		expect(set).toEqual(['none', ''])
		raf.mockRestore()
		scroller.remove()
	})
})
