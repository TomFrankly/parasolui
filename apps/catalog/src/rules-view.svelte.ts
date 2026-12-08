/**
 * The design rules as a data source for @parasolui/views: read-only (it has no `can.edit`, so nothing
 * in a view types, drags or adds), one row per rule. The trial of a catalog list drawn by the
 * data views instead of its own list; the view's settings are kept in this browser.
 */
import { makeView, type CellData, type DataSource, type Field, type Value, type ViewConfig } from '@parasolui/views/core'
import type { Hue } from '@parasolui/tokens/hues'
import { entries, type Entry } from './catalog'
import { hasExample } from './examples'

const rules = entries.filter((e) => e.kind === 'rule')
const byRow = new Map(rules.map((e) => [e.id, e]))
/** The checks that enforce each rule, by rule number. */
const checkedBy = new Map<number, string[]>()
for (const c of entries) if (c.kind === 'check') for (const n of c.rules ?? []) checkedBy.set(Number(n), [...(checkedBy.get(Number(n)) ?? []), c.id])

const GROUP_HUES: Hue[] = ['blue', 'violet', 'teal', 'amber', 'green', 'rose', 'indigo', 'orange', 'slate']
const options = (pick: (e: Entry) => string) => [...new Set(rules.map(pick))].map((label, i) => ({ id: label, label, hue: GROUP_HUES[i % GROUP_HUES.length] }))

const FIELDS: Field[] = [
	{ id: 'number', name: 'No.', type: 'number', readOnly: true, numbersRows: true },
	{ id: 'name', name: 'Rule', type: 'text', primary: true, readOnly: true },
	{ id: 'group', name: 'Group', type: 'choice', options: options((e) => e.group), readOnly: true },
	{ id: 'checks', name: 'Checked by', type: 'ref', many: true, readOnly: true, note: 'The checks that enforce it' },
	{ id: 'example', name: 'Example', type: 'checkbox', readOnly: true, note: 'Whether its page shows a live example' },
	{ id: 'date', name: 'Added', type: 'date', readOnly: true },
	{ id: 'origin', name: 'From', type: 'choice', options: options((e) => e.origin), readOnly: true },
	{ id: 'summary', name: 'Summary', type: 'text', readOnly: true },
]

function value(e: Entry, field: string): Value {
	if (field === 'number') return Number(e.number)
	if (field === 'name') return e.name
	if (field === 'group') return e.group
	if (field === 'checks') return checkedBy.get(Number(e.number)) ?? []
	if (field === 'example') return hasExample(e)
	if (field === 'date') return e.date ?? null
	if (field === 'origin') return e.origin
	if (field === 'summary') return e.summary
	return null
}

export const rulesSource: DataSource = {
	fields: FIELDS,
	rows: rules.map((e) => e.id),
	can: {},
	cell(row, field): CellData {
		const e = byRow.get(row)
		const v = e ? value(e, field) : null
		return { value: v, origin: v === null ? 'none' : 'typed' }
	},
	write() {},
	writeText() {},
}

const KEY = 'parasol-catalog:rules-view'
function starter(): ViewConfig {
	const v = makeView(FIELDS, { name: 'Rules', sorts: [{ field: 'number', dir: 'asc' }] })
	v.fields = ['name', 'number', 'group', 'checks', 'example', 'date', 'origin', 'summary'].map((id) => ({ id, hidden: id === 'summary' || id === 'origin' || undefined }))
	return v
}
function load(): ViewConfig {
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
		if (saved?.fields?.length) return saved
	} catch {
		// No saved view (or storage is off): the starter.
	}
	return starter()
}

class RulesView {
	view = $state(load())
	reset() {
		this.view = starter()
	}
}
export const rulesView = new RulesView()

$effect.root(() => {
	$effect(() => {
		const json = JSON.stringify(rulesView.view)
		try {
			localStorage.setItem(KEY, json)
		} catch {
			// Storage off: the view lasts until reload.
		}
	})
})
