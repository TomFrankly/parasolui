// A search leaves out the numbers and dates whose text can't hold it (core/could-hold), told from
// the property's settings. Checked against the text itself: whatever a value reads as, every part of
// that text is something its property could hold.
import { describe, expect, it } from 'vitest'
import { couldHold } from './could-hold'
import { formatValue } from './types'
import type { Field, Value } from './model'

const field = (type: Field['type'], more: Partial<Field> = {}): Field => ({ id: 'f', name: 'F', type, ...more })
let seed = 7
const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647), seed % n)

const NUMBERS = [field('number'), field('number', { numberFormat: 'plain' }), ...[0, 2, 8].map((decimals) => field('number', { decimals })), field('number', { auto: 'id', idPrefix: 'TASK' })]
const DATES = [undefined, 'full', 'mdy', 'dmy', 'ymd', 'relative', 'hide-year'].flatMap((dateFormat) => [undefined, '12h', '24h'].map((timeFormat) => field('date', { dateFormat, timeFormat } as Partial<Field>)))
const two = (n: number) => String(n).padStart(2, '0')
const number = (): Value => [rnd(100), -rnd(1e9) / 1000, rnd(1e9) * 1e14, 1 / (1 + rnd(1e6)), NaN, -Infinity, 'ten', null][rnd(8)]
const date = (): Value => {
	const day = `${1000 + rnd(9000)}-${two(1 + rnd(12))}-${two(1 + rnd(31))}`
	return [day, `${day}T${two(rnd(24))}:${two(rnd(60))}`, `${day}T${two(rnd(24))}:${two(rnd(60))}:12.345Z`, `${new Date().getFullYear()}-${day.slice(5)}`, 'soon', null][rnd(6)]
}

describe('couldHold', () => {
	it('says so of every part of every text', () => {
		for (const [fields, value] of [[NUMBERS, number], [DATES, date]] as const) {
			for (let k = 0; k < 4000; k++) {
				const f = fields[rnd(fields.length)]
				const v = value()
				const text = formatValue(v, f).toLowerCase()
				const from = rnd(text.length + 1)
				const part = text.slice(from, from + 1 + rnd(6))
				if (!couldHold(f, part)) expect.fail(`${JSON.stringify(f)} ${v} reads "${text}", which holds "${part}"`)
			}
		}
	})

	it('leaves out what a number or a date never reads as', () => {
		for (const f of NUMBERS.slice(0, -1)) for (const q of ['japan', '3 rows', 'jan']) expect(couldHold(f, q), q).toBe(false)
		for (const f of DATES) for (const q of ['japan', 'zzz', 'row 3']) expect(couldHold(f, q), q).toBe(false)
	})

	it('looks through every property that could read as anything', () => {
		const any = [field('text'), field('choice'), field('checkbox'), field('ref'), field('number', { kind: 'money' }), field('date', { formula: 'x' }), field('number', { auto: 'id', idPrefix: 'JAPAN' })]
		for (const f of any) expect(couldHold(f, 'japan')).toBe(true)
	})
})
