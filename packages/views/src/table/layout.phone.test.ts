import { describe, expect, it } from 'vitest'
import type { Field } from '../core/model'
import { makeView } from '../core/view'
import { columns, GUTTER, PHONE_FROZEN } from './layout'

const FIELDS: Field[] = [
	{ id: 'title', name: 'Title', type: 'text', primary: true },
	{ id: 'n', name: 'Count', type: 'number' },
	{ id: 'when', name: 'When', type: 'date' },
	{ id: 'done', name: 'Done', type: 'checkbox' },
]

describe('a table on a phone', () => {
	it('narrows the frozen title so the next columns show beside it', () => {
		const cols = columns(makeView(FIELDS), FIELDS, 375)
		expect(cols[0].frozen).toBe(true)
		expect(cols[0].width).toBeLessThanOrEqual(Math.floor((375 - GUTTER) * PHONE_FROZEN))
		// The second column starts well inside the screen, with room for it.
		expect(cols[1].left + cols[1].width).toBeLessThanOrEqual(375)
	})
	it('leaves a tablet-wide table as it was', () => {
		const wide = columns(makeView(FIELDS), FIELDS, 800)
		expect(wide[0].width).toBeGreaterThanOrEqual(260)
	})
})
