// The view's search marked in its drawn items (parts/search-marks): every place an item's text holds
// it, any case, but not a row's number, and the marks follow the search and the items drawn.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { matchRanges, searchMarks, SEARCH_MATCH_HIGHLIGHT } from './search-marks.svelte'

const html = `
	<div data-row-id="a"><span data-search-skip>14</span><span>Work 14</span><span class="tag">1400s</span></div>
	<div data-row-id="b"><span>Work 2</span><b>Glass</b> and <i>glass</i></div>
	<div class="header">Height 14</div>`

function root() {
	const el = document.createElement('div')
	el.innerHTML = html
	document.body.append(el)
	return el
}
const textOf = (r: AbstractRange) => (r.startContainer.nodeValue ?? '').slice(r.startOffset, r.endOffset)
const marked = (ranges: AbstractRange[]) => ranges.map((r) => `${(r.startContainer.parentElement as HTMLElement).closest('[data-row-id]')!.getAttribute('data-row-id')}:${textOf(r)}`)

afterEach(() => {
	document.body.innerHTML = ''
	vi.unstubAllGlobals()
})

describe('matchRanges', () => {
	it("marks the search in the items' text, any case, and not a row's number or what's outside the items", () => {
		const el = root()
		expect(marked(matchRanges(el, '14'))).toEqual(['a:14', 'a:14'])
		expect(marked(matchRanges(el, 'glass'))).toEqual(['b:Glass', 'b:glass'])
		expect(matchRanges(el, 'height')).toEqual([])
		expect(matchRanges(el, '')).toEqual([])
	})

	it('walks an item inside another once', () => {
		const el = root()
		el.querySelector('[data-row-id="b"]')!.insertAdjacentHTML('beforeend', '<div data-row-id="c">glass</div>')
		expect(matchRanges(el, 'glass')).toHaveLength(3)
	})
})

describe('searchMarks', () => {
	let registry: Map<string, { ranges: AbstractRange[] }>
	beforeEach(() => {
		registry = new Map()
		vi.stubGlobal('CSS', { highlights: registry })
		vi.stubGlobal(
			'Highlight',
			class {
				ranges: AbstractRange[]
				constructor(...ranges: AbstractRange[]) {
					this.ranges = ranges
				}
			},
		)
		vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => setTimeout(() => f(0), 0) as unknown as number)
		vi.stubGlobal('cancelAnimationFrame', (h: number) => clearTimeout(h))
	})
	const frame = () => new Promise((r) => setTimeout(r, 5))
	const texts = () => registry.get(SEARCH_MATCH_HIGHLIGHT)?.ranges.map(textOf) ?? []

	it('marks the search while it is set, follows the items drawn, and lets go when it ends', async () => {
		const el = root()
		let search = $state('')
		const stop = $effect.root(() => {
			$effect(() => searchMarks(() => search)(el))
		})
		await frame()
		expect(registry.has(SEARCH_MATCH_HIGHLIGHT)).toBe(false)
		search = ' GLASS '
		flushSync()
		await frame()
		expect(texts()).toEqual(['Glass', 'glass'])
		// A row drawn (scrolled in) is marked too.
		el.insertAdjacentHTML('beforeend', '<div data-row-id="d">Stained glass</div>')
		await frame()
		expect(texts()).toEqual(['Glass', 'glass', 'glass'])
		search = ''
		flushSync()
		await frame()
		expect(registry.has(SEARCH_MATCH_HIGHLIGHT)).toBe(false)
		search = 'work'
		flushSync()
		await frame()
		expect(texts()).toEqual(['Work', 'Work'])
		stop()
		expect(registry.has(SEARCH_MATCH_HIGHLIGHT)).toBe(false)
	})
})
