/**
 * Whether any text a property's values can read as could hold a search, told from the property
 * alone: a number is digits and a few marks, and a date is digits and the names of months and times
 * of day, so a search for a word needn't read, format or look through those columns at all. True
 * whenever that isn't known.
 */
import type { Field } from './model'
import { TYPES } from './types'

/** By the settings a number or a date is written by: everything that can stand between its digits, lowercased; null when that can't be listed. */
const between = new Map<string, readonly string[] | null>()
const RUN = /[^0-9]+/g

export function couldHold(f: Field, q: string): boolean {
	const { type } = f
	// A formula's value can be of another type than its property.
	if ((type !== 'number' && type !== 'date') || f.kind !== undefined || f.formula !== undefined || f.auto === 'id') return true
	const key = type === 'number' ? `n ${f.numberFormat} ${f.decimals}` : `d ${f.dateFormat} ${f.timeFormat}`
	let runs = between.get(key)
	if (runs === undefined) between.set(key, (runs = runsOf(f)))
	return !runs || (q.match(RUN) ?? []).every((r) => runs.some((x) => x.includes(r)))
}

function runsOf(f: Field): readonly string[] | null {
	const { calendar, numberingSystem } = new Intl.DateTimeFormat().resolvedOptions()
	// Other calendars can name years, and other digits aren't told from words here.
	if (calendar !== 'gregory' || numberingSystem !== 'latn' || new Intl.NumberFormat().resolvedOptions().numberingSystem !== 'latn') return null
	const out = new Set<string>()
	const read = (v: string | number) => {
		for (const r of TYPES[f.type].format(v, f).toLowerCase().match(RUN) ?? []) out.add(r)
	}
	if (f.type === 'number') for (const v of [-1234567.891, 1234567.891, -0.5, -0, 1e21, -1e21, 1e-7, NaN, Infinity, -Infinity]) read(v)
	else {
		// Every day, and every hour in every month; in this year and another, as a date can leave out this one.
		const two = (n: number) => String(n).padStart(2, '0')
		for (const y of [new Date().getFullYear(), 2001]) {
			for (let m = 1; m <= 12; m++) {
				for (let d = 1; d <= 31; d++) read(`${y}-${two(m)}-${two(d)}`)
				for (let h = 0; h < 24; h++) read(`${y}-${two(m)}-15T${two(h)}:30`)
			}
		}
	}
	return [...out]
}
