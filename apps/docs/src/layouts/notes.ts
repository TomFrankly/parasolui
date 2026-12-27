/**
 * The layouts' sample data: a small set of notes, the same in every layout, so the pictures differ
 * only in how they lay it out. Kept in memory: a reload starts it again.
 */
import { MemorySource } from '@parasolui/views'
import type { Field, FilterItem } from '@parasolui/views/core'
import { fromMarkdown } from '@parasolui/editor/markdown'
import { docJSON, schema } from '@parasolui/editor/schema'

export const FIELDS: Field[] = [
	{ id: 'title', name: 'Title', type: 'text', primary: true },
	{
		id: 'topic',
		name: 'Topic',
		type: 'choice',
		options: [
			{ id: 'garden', label: 'Garden', hue: 'green' },
			{ id: 'kitchen', label: 'Kitchen', hue: 'amber' },
			{ id: 'travel', label: 'Travel', hue: 'blue' },
		],
	},
	{ id: 'updated', name: 'Updated', type: 'date' },
	{ id: 'pinned', name: 'Pinned', type: 'checkbox' },
]

const NOTES: [title: string, topic: string, updated: string, text: string, pinned?: boolean][] = [
	['Raised beds, spring plan', 'garden', '2026-03-14', 'Three beds this year, moved a little further from the wall so the back row gets sun before noon.\n\n## What goes where\n\n- Bed one: broad beans, then zucchini in June\n- Bed two: lettuce, radish and spring onions\n- Bed three: tomatoes, with basil along the front\n\n## Before planting\n\nTurn in the compost, water it well, and leave it for a week. The last frost is usually in the second week of April, so the tomatoes stay indoors until then.\n\nThe netting from last year is in the shed. Two of the hoops are bent and want replacing.', true],
	['Sourdough, third try', 'kitchen', '2026-03-12', 'Wetter dough and a longer rest. The crumb opened up at last.\n\n## Timings\n\n- Mix at 9, folds every half hour until noon\n- Shape at 3, then overnight in the fridge\n- Bake from cold, 25 minutes covered and 20 without'],
	['Lisbon in four days', 'travel', '2026-03-09', 'Stay near Graça, for the view and the tram.\n\n## Day one\n\nWalk down through Alfama before it gets hot. Lunch by the river.'],
	['Seeds to order', 'garden', '2026-03-05', 'Broad beans, two kinds of basil and a late carrot.'],
	['Weeknight dal', 'kitchen', '2026-03-02', 'Red lentils, a can of tomatoes, and cumin seeds bloomed in butter at the end.'],
	['Night train to Vienna', 'travel', '2026-02-26', 'Book the two-berth cabin early. Breakfast comes at seven.'],
	['Pruning the apple tree', 'garden', '2026-02-21', 'Take out what crosses, and open the middle to the light.'],
	['Pickled onions', 'kitchen', '2026-02-18', 'Equal parts vinegar and water, a spoon of sugar and half a spoon of salt.'],
	['What to pack for the coast', 'travel', '2026-02-11', 'Rain shell, the small stove and more socks than seems right.'],
]

const id = (i: number) => `n${i + 1}`

export const source = new MemorySource(
	FIELDS,
	NOTES.map(([title, topic, updated, , pinned], i) => ({ id: id(i), values: { title, topic, updated, pinned: !!pinned } })),
)
NOTES.forEach(([, , , text], i) => source.setBody(id(i), docJSON(fromMarkdown(text, schema)), { outside: true }))

/** The rule for one folder's notes; none for All notes. */
export const inFolder = (page: string): FilterItem[] | undefined => (page === 'all' ? undefined : [{ id: 'folder', field: 'topic', op: 'is', value: [page] }])
