// Typing in a view's search shows the list from its top again, in every layout that lists rows (design rule 22).
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import ViewHost from './ViewHost.svelte'
import { MemorySource } from './sources/memory.svelte'
import { makeView, type ViewConfig, type ViewKind } from './core/view'
import type { Field } from './core/model'
import { loadAll } from './load-all'

beforeAll(loadAll)
if (!Element.prototype.animate) {
	Element.prototype.animate = function () {
		return { cancel() {}, finish() {}, finished: Promise.resolve(), onfinish: null, currentTime: 0, playState: 'finished' } as unknown as Animation
	}
}
afterEach(cleanup)

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] },
	{ id: 'size', name: 'Size', type: 'choice', options: [{ id: 's', label: 'S' }] },
]
const LAYOUTS: [name: string, scroller: string, view: Partial<ViewConfig>][] = [
	['table', '.dv-scroll', {}],
	['list', '.dv-list', {}],
	['gallery', '.dv-gallery', {}],
	['board', '.dv-cards', { group: { field: 'kind', collapsed: [] } }],
	['board, sub-grouped', '.dv-board', { group: { field: 'kind', collapsed: [] }, subgroup: { field: 'size', collapsed: [] } }],
]

describe.each(LAYOUTS)('%s', (name, scroller, extra) => {
	it('goes back to its top as a search is typed, and stays where it is otherwise', async () => {
		const source = new MemorySource(structuredClone(FIELDS), Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, kind: 'a', size: 's' } })))
		const view = $state(makeView(FIELDS, { kind: name.split(',')[0] as ViewKind, ...extra }))
		render(ViewHost, { source, view })
		await tick()
		const el = document.querySelector<HTMLElement>(scroller)!
		const scroll = (to: number) => ((el.scrollTop = to), el.dispatchEvent(new Event('scroll')))
		const search = async (text: string) => {
			view.search = text
			flushSync()
			await tick()
		}
		scroll(240)
		view.sorts = [{ field: 'name', dir: 'desc' }]
		flushSync()
		await tick()
		expect(el.scrollTop).toBe(240)
		await search('r')
		expect(el.scrollTop).toBe(0)
		scroll(80)
		await search('ro')
		expect(el.scrollTop).toBe(0)
	})
})
