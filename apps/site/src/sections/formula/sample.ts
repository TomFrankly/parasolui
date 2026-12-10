/**
 * The "try a formula" cell's data: one book's properties and the example formulas. Plain data, so
 * the cell's first paint needs none of the formula language; Live.svelte turns these into formula
 * values once the editor has loaded.
 */

export type SampleProperty = {
	key: string
	name: string
	icon: string
	type: 'text' | 'number' | 'checkbox' | 'date'
	value: string | number | boolean
	/** The value as the property list shows it. */
	shown: string
}

export const ROW: SampleProperty[] = [
	{ key: 'title', name: 'Title', icon: 'lucide:type', type: 'text', value: 'The Iliad', shown: 'The Iliad' },
	{ key: 'pages', name: 'Pages', icon: 'lucide:hash', type: 'number', value: 704, shown: '704' },
	{ key: 'price', name: 'Price', icon: 'lucide:hash', type: 'number', value: 12.5, shown: '12.5' },
	{ key: 'read', name: 'Read', icon: 'lucide:square-check-big', type: 'checkbox', value: true, shown: 'Yes' },
	{ key: 'finished', name: 'Finished', icon: 'lucide:calendar', type: 'date', value: '2026-03-14', shown: 'Mar 14, 2026' },
]

const ref = (key: string) => `{{ref:${key}}}`

export type SampleFormula = {
	name: string
	/** What it does, for the button's tooltip. */
	about: string
	source: string
	/** What the result reads before the editor has loaded (the look-alike's preview). */
	result: string
	type: string
}

export const EXAMPLES: SampleFormula[] = [
	{ name: 'Condition', about: 'Long or short, by its page count', source: `if(${ref('pages')} > 300, "Long read", "Quick read")`, result: 'Long read', type: 'Text' },
	{ name: 'Math', about: 'Price per 100 pages', source: `round(${ref('price')} / ${ref('pages')} * 100, 2)`, result: '1.78', type: 'Number' },
	{ name: 'Date', about: 'The date it was finished, written out', source: `formatDate(${ref('finished')}, "MMMM d, yyyy")`, result: 'March 14, 2026', type: 'Text' },
	{ name: 'Text', about: 'The title in capitals, with a check once read', source: `${ref('title')}.upper() + if(${ref('read')}, " ✓", "")`, result: 'THE ILIAD ✓', type: 'Text' },
]

/** A formula's source as the editor's document: each property it names becomes a chip. */
export function documentOf(source: string) {
	const refs: Record<string, { id: string; name: string }> = {}
	for (const m of source.matchAll(/\{\{ref:([^}]+)\}\}/g)) {
		const p = ROW.find((x) => x.key === m[1])
		if (p) refs[p.key] = { id: p.key, name: p.name }
	}
	return { version: 1 as const, source, refs }
}
