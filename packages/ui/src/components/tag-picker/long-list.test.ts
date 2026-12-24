// TagPicker with more options than it draws: the rows drawn are the ones a plain list would have at
// those places, the highlighted row is always drawn, and the picker is as wide as its widest row.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import TagPicker, { type TagOption } from './tag-picker.svelte'
import { widestRows, Widths } from './widest'

// No canvas here, so the picker finds no widest rows; widestRows is tested on its own below.
beforeAll(() => void vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null))
afterEach(cleanup)
vi.setConfig({ testTimeout: 20_000 })

/** The same numbers each run. */
function random(seed: number) {
	let x = seed
	return (m: number) => ((x = (x * 48271) % 2147483647), x % m)
}
const WORDS = ['Alpha', 'beta', 'Émile', 'İstanbul', 'straße', '日本語', 'שלום', '😀 smile', 'e\u0301clair', 'WWWW', 'iiii', '0']
const optionsOf = (n: number, r: (m: number) => number): TagOption[] => Array.from({ length: n }, (_, i) => ({ id: `o${i}`, label: `${WORDS[r(WORDS.length)]} ${r(3) ? i : r(40)}`, ...(i < 3 && r(2) ? { note: 'Group' } : {}) }))

const field = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Labels' })
const drawn = () => screen.getAllByRole('option').map((li) => ({ at: Number(li.dataset.index), text: li.textContent!.replace(/\s+/g, ' ').trim(), picked: li.getAttribute('aria-selected') === 'true', setsize: li.getAttribute('aria-setsize'), posinset: li.getAttribute('aria-posinset') }))
const active = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '')

describe('a long TagPicker', () => {
	it('draws a part of the list, each row as a plain list would have it there, through typing, moving and picking', async () => {
		for (let seed = 1; seed <= 5; seed++) {
			const r = random(seed)
			const options = optionsOf([151, 400, 1000][seed % 3], r)
			const onchange = vi.fn()
			const oncreate = vi.fn()
			const { unmount } = render(TagPicker, { options, value: [], multiple: true, label: 'Labels', onchange, oncreate })
			let value: string[] = []
			let query = ''
			let hi = 0
			for (let step = 0; step < 14; step++) {
				// The list, worked out plainly.
				const listed = () => {
					const q = query.trim().toLowerCase()
					const rows = options.filter((o) => o.label.toLowerCase().includes(q)).map((o) => ({ id: o.id, text: [o.label, o.note].filter(Boolean).join(' '), label: o.label }))
					if (q && !rows.some((o) => o.label.toLowerCase() === q)) rows.push({ id: '', text: `Add ${query.trim()}`, label: query.trim() })
					return rows
				}
				const act = r(5)
				if (act < 2) {
					query = act ? ['a', '1', 'é', 'S', '日', 'ß 1'][r(6)] : ''
					if (field().value !== query) hi = 0
					await fireEvent.input(field(), { target: { value: query } })
				} else if (act < 4) {
					const up = r(3) === 0
					await fireEvent.keyDown(field(), { key: up ? 'ArrowUp' : 'ArrowDown' })
					hi = (hi + (up ? -1 : 1) + listed().length) % listed().length
				} else if (query.trim()) {
					const at = listed()[hi]
					await fireEvent.keyDown(field(), { key: 'Enter' })
					if (at.id) {
						value = value.includes(at.id) ? value.filter((x) => x !== at.id) : [...value, at.id]
						expect(onchange).toHaveBeenLastCalledWith(value)
					} else expect(oncreate).toHaveBeenLastCalledWith(at.label)
					query = ''
					hi = 0
				}
				const rows = listed()
				const long = rows.length > 150
				const got = drawn()
				expect(got).toEqual(got.map(({ at }) => ({ at, text: rows[at].text, picked: value.includes(rows[at].id), setsize: long ? String(rows.length) : null, posinset: long ? String(at + 1) : null })))
				if (long) expect(got.length).toBeLessThan(120)
				else expect(got.length).toBe(rows.length)
				expect(active()?.dataset.index).toBe(String(hi))
			}
			unmount()
		}
	})

	it('keeps the highlighted row drawn, as ↑ goes from the first row to the last', async () => {
		const options = optionsOf(5000, random(3))
		render(TagPicker, { options, label: 'Labels' })
		await fireEvent.keyDown(field(), { key: 'ArrowUp' })
		expect(active()).toHaveProperty('dataset.index', '4999')
		expect(screen.getAllByRole('option').at(-1)).toBe(active())
		expect(screen.getAllByRole('option').length).toBeLessThan(120)
	})

	it('finds options an app renamed, added or took out of its own list while it was open', async () => {
		for (const n of [20, 400]) {
			const r = random(n)
			const options = optionsOf(n, r)
			const { unmount } = render(TagPicker, { options, label: 'Labels', oncreate: vi.fn() })
			for (let step = 0; step < 12; step++) {
				options[r(options.length)].label = `New ${WORDS[r(WORDS.length)]} ${step}`
				options[r(options.length)].note = r(2) ? 'Group' : undefined
				if (r(2)) options.splice(r(options.length), 1)
				if (r(2)) options.splice(r(options.length), 0, { id: `x${step}`, label: `${WORDS[r(WORDS.length)]} x` })
				const query = ['new', 'x', 'WWWW', `New 0 ${step}`, 'e', 'none'][step % 6]
				await fireEvent.input(field(), { target: { value: query } })
				const q = query.toLowerCase()
				const want = options.filter((o) => o.label.toLowerCase().includes(q)).map((o) => [o.label, o.note].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim())
				if (!options.some((o) => o.label.toLowerCase() === q)) want.push(`Add ${query}`)
				const got = drawn()
				expect(got[0].setsize ?? `${got.length}`).toBe(`${want.length}`)
				for (const o of got) expect(o.text, `${n} options, step ${step}, row ${o.at}`).toBe(want[o.at])
			}
			unmount()
		}
	})
})

describe('a long TagPicker that’s scrolled', () => {
	/** A layout of 26px rows in a 224px list, which jsdom doesn't have. */
	function laidOut() {
		vi.stubGlobal('CSS', { supports: () => true, escape: (s: string) => s })
		vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(224)
		vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(26)
		vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
			const list = this.closest('[role="listbox"]')
			return new DOMRect(0, this.dataset.index && list ? Number(this.dataset.index) * 26 - list.scrollTop : 0, 100, 26)
		})
	}
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
	})
	const at = () => {
		const list = screen.getByRole('listbox')
		return screen.getAllByRole('option').map((li) => [li.textContent!.trim(), Number(li.dataset.index) * 26 - list.scrollTop] as const).filter(([, top]) => top > -26 && top < 224)
	}
	const scroll = async (top: number) => {
		screen.getByRole('listbox').scrollTop = top
		await fireEvent.scroll(screen.getByRole('listbox'))
	}
	const options = Array.from({ length: 400 }, (_, i) => ({ id: `o${i}`, label: `${i % 3 ? 'even' : 'odd'} ${i}` }))

	it('is at the same place again once a letter typed is deleted', async () => {
		laidOut()
		render(TagPicker, { options, label: 'Labels' })
		for (const top of [2610, 5005, 9100]) {
			await scroll(top)
			const before = at()
			await fireEvent.input(field(), { target: { value: 'odd' } })
			const typed = at()
			// The first row on the screen that's still listed hasn't moved.
			const [kept, y] = before.find(([label]) => label.startsWith('odd'))!
			expect(typed).toContainEqual([kept, y])
			await fireEvent.input(field(), { target: { value: '' } })
			expect(at()).toEqual(before)
		}
	})
	it('doesn’t follow a row the app lists first once it’s picked', async () => {
		laidOut()
		const { rerender } = render(TagPicker, { options, label: 'Labels' })
		await scroll(2610)
		const before = at()
		const [first] = before[0]
		await rerender({ options: [...options.filter((o) => o.label === first), ...options.filter((o) => o.label !== first)] })
		expect(at().slice(1)).toEqual(before.slice(1))
	})
})

describe('widestRows', () => {
	// A made-up font: each character's own width, pairs a little tighter (kerning).
	const wide = (c: string) => 4 + (c.codePointAt(0)! % 13)
	const measure = (text: string) => [...text].reduce((w, c, i, all) => w + wide(c) - (i && all[i - 1] < c ? 0.25 : 0), 0)

	it('gives the widest row of each kind, as measuring every one does', () => {
		for (let seed = 1; seed <= 300; seed++) {
			const r = random(seed)
			const rows = optionsOf(r(60), r).map((o) => (r(4) ? o : { ...o, note: WORDS[r(WORDS.length)] }))
			const picked = new Set(rows.filter(() => r(5) === 0).map((o) => o.id))
			const width = (o: TagOption) => measure(o.label) + (o.note ? measure(o.note) : 0)
			const kind = (o: TagOption) => `${!!o.note} ${picked.has(o.id)}`
			const most = new Map<string, number>()
			for (const o of rows) most.set(kind(o), Math.max(most.get(kind(o)) ?? 0, width(o)))
			const got = widestRows(rows, picked, new Widths(measure), new Widths(measure))
			expect(Object.fromEntries(got.map((o) => [kind(o), width(o)]))).toEqual(Object.fromEntries(most))
		}
	})

	it('measures few of them', () => {
		const rows = optionsOf(5000, random(9))
		const calls = vi.fn(measure)
		widestRows(rows, new Set(), new Widths(calls), new Widths(calls))
		expect(calls.mock.calls.length).toBeLessThan(200)
	})
})
