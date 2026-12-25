// A gallery's group headings say which row of it they are, whatever a group is called.
import { afterEach, beforeAll, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import ViewHost from '../ViewHost.svelte'
import { MemorySource } from '../sources/memory.svelte'
import { makeView, type Field } from '../core'
import { loadAll } from '../load-all'

beforeAll(loadAll)
afterEach(cleanup)

for (const n of [9, 400])
	it(`numbers a heading after the lines before it, with a group called h and one of no value (${n} rows)`, () => {
		const options = ['h', '0', '1'].map((id) => ({ id, label: `Group ${id}` }))
		const fields: Field[] = [{ id: 'name', name: 'Name', type: 'text', primary: true }, { id: 'team', name: 'Team', type: 'choice', options }]
		const source = new MemorySource(fields, Array.from({ length: n }, (_, i) => ({ id: `r${i}`, values: { name: `Row ${i}`, team: [null, 'h', '0', '1'][i % 4] } })))
		const view = $state(makeView(fields, { kind: 'gallery' }))
		view.group = { field: 'team', collapsed: ['h', '0', '1', ''] }
		render(ViewHost, { source, view })
		flushSync()
		const heads = [...document.querySelectorAll('[data-flip-key^="group:"]')]
		expect(heads.length).toBe(4)
		expect(heads.map((h) => Number(h.getAttribute('aria-rowindex')))).toEqual([1, 2, 3, 4])
		// The first group open: its lines come before the next heading.
		view.group = { field: 'team', collapsed: ['0', '1', ''] }
		flushSync()
		const at = [...document.querySelectorAll('[aria-rowindex]')].map((el) => Number(el.getAttribute('aria-rowindex')))
		expect(at.every((x, i) => x === i + 1 || x > at[i - 1])).toBe(true)
		expect(new Set(at).size).toBe(at.length)
	})
