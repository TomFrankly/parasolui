/**
 * A field kind for the examples: a date whose "is" test also takes a day by name (Today,
 * Tomorrow, Yesterday) before its typed one, which the list calls "Custom date"
 * (FilterOp.argChoices and argLabel). The kind keeps the date type's other tests.
 */
import { dayOf, TYPES, type FilterOp } from '@parasolui/views/core'
import type { FieldKind } from '@parasolui/views'

const pad = (n: number) => String(n).padStart(2, '0')
/** The day `n` days from today, as a date value (local). */
export function day(n: number): string {
	const d = new Date()
	d.setDate(d.getDate() + n)
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const NAMED: Record<string, number> = { today: 0, tomorrow: 1, yesterday: -1 }
/** The date type's "is", reading a name as its day and anything else as a date. */
const isDay: FilterOp = {
	id: 'is',
	label: 'is',
	arg: 'date',
	argChoices: [
		{ value: 'today', label: 'Today' },
		{ value: 'tomorrow', label: 'Tomorrow' },
		{ value: 'yesterday', label: 'Yesterday' },
	],
	argLabel: 'Custom date',
	test: (v, a) => !!v && dayOf(v) === (String(a) in NAMED ? day(NAMED[String(a)]) : dayOf(a)),
}

export const dueKind: FieldKind = {
	id: 'due',
	type: 'date',
	label: 'Due date',
	icon: 'lucide:calendar',
	addable: true,
	def: { ops: [isDay, ...TYPES.date.ops.filter((o) => o.id !== 'is')] },
}
