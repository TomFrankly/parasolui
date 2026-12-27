// What a table's columns do before anyone sets them: only the title wraps, and a column starts wide
// enough for its name.
import { describe, expect, it } from 'vitest'
import { makeView, setWidth, setWrap, widthOf, wraps } from './view'
import type { Field } from './model'

const FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'notes', name: 'Notes', type: 'text' },
	{ id: 'done', name: 'Finished by end of quarter', type: 'checkbox' },
]
const [name, notes, done] = FIELDS

describe('wrapping', () => {
	it('is on for the title only, until the view says', () => {
		const v = makeView(FIELDS)
		expect(wraps(v, name)).toBe(true)
		expect(wraps(v, notes)).toBe(false)
	})
	it('is what the view says, either way', () => {
		const v = makeView(FIELDS)
		setWrap(v, 'notes', true)
		setWrap(v, 'name', false)
		expect(wraps(v, notes)).toBe(true)
		expect(wraps(v, name)).toBe(false)
	})
})

describe('a column’s first width', () => {
	it('has room for a long name, up to a limit', () => {
		const v = makeView(FIELDS)
		const long = widthOf(v, done)
		expect(long).toBeGreaterThan(done.name.length * 7)
		expect(widthOf(v, { ...done, name: done.name.repeat(9) })).toBe(240)
		expect(widthOf(v, { ...done, name: 'Done' })).toBeLessThan(long)
	})
	it('gives way to one set by hand', () => {
		const v = makeView(FIELDS)
		setWidth(v, 'done', 90)
		expect(widthOf(v, done)).toBe(90)
	})
})
