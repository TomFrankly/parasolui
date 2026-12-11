// A list grouped many ways draws only the groups near the screen: the rest stand as a space above
// and one below. Every group drawn, each part of a load drew every heading and its gaps again.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)

const GROUPS = 200
const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'stage', name: 'Stage', type: 'choice', options: Array.from({ length: GROUPS }, (_, i) => ({ id: `o${i}`, label: `Option ${i}`, hue: 'gray' as const })) },
]
const ROWS = Array.from({ length: GROUPS * 2 }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, stage: `o${i % GROUPS}` } }))

describe('a list with many groups', () => {
	it('draws the groups near the screen, with the rest as space above and below', async () => {
		const s = new MemorySource(structuredClone(FIELDS), structuredClone(ROWS))
		render(ViewHost, { source: s, view: { ...makeView(s.fields, { kind: 'list' }), group: { field: 'stage', collapsed: [] } } })
		const grid = await screen.findByRole('grid', { name: 'List' })
		const drawn = await screen.findAllByTestId('list-group')
		expect(drawn.length).toBeGreaterThan(0)
		expect(drawn.length).toBeLessThan(GROUPS / 4)
		// The first groups are drawn, and a space below stands for the others.
		expect(drawn[0]).toHaveAttribute('data-flip-key', 'group:o0')
		const below = drawn.at(-1)!.nextElementSibling as HTMLElement
		expect(below).toHaveAttribute('aria-hidden', 'true')
		expect(parseFloat(below.style.height)).toBeGreaterThan(0)
		expect(grid.querySelectorAll(':scope > section').length).toBe(drawn.length)
	})
})
