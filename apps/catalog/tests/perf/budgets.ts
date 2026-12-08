/**
 * Count budgets: the most of each kind of work one interaction may do, the same at every
 * list size, so work that grows with the item count fails at 500 items. Counted by
 * perf/counters.ts and held by counts.spec.ts; what each count means is in counters.ts.
 *
 * A budget is set a little over what the part does today at 500 items, where a list is already
 * windowed (rule 86): what it draws is bounded by the window, never by the list. A count left
 * out has no ceiling of its own. `entry` is the catalog page a failure links to. `restyled` (from a
 * Chromium trace) moves by one or two between runs of an animated interaction, so it has more room.
 */
import type { Counts } from './counters'

export type Budget = {
	/** The catalog entry whose part this measures. */
	entry: string
	/** What is done, and why the ceiling is what it is. */
	what: string
	/** `#/perf` query for the fixture (Perf.svelte); `rows` is added per size. */
	fixture: string
	max: Partial<Counts>
}

export const BUDGETS: Record<string, Budget> = {
	'listpane-arrows': {
		entry: 'part:listpane',
		what: 'Five ↓ presses in a ListPane: moves the selection and the active row. Only the two rows that change state are written; reads stay within the drawn window.',
		fixture: 'part=listpane',
		max: { rects: 4, styles: 4, sizes: 12, attrReads: 150, attrWrites: 36, nodes: 4, text: 4, frames: 4, restyled: 100 },
	},
	'listpane-end': {
		entry: 'part:listpane',
		what: 'End, then Home, in a ListPane: a jump past the window swaps in one window of rows (about 25), never the list.',
		fixture: 'part=listpane',
		max: { rects: 4, styles: 6, sizes: 36, attrReads: 170, attrWrites: 16, nodes: 120, text: 4, frames: 4, restyled: 450 },
	},
	'datatable-arrows': {
		entry: 'part:datatable',
		what: 'Five ↓ presses in a DataTable: the selection moves and the row is revealed from its index (virtual.ts revealOffset: one scrollTop read a press, no rect reads).',
		fixture: 'part=datatable',
		max: { rects: 4, styles: 4, sizes: 12, attrReads: 18, attrWrites: 36, nodes: 4, text: 4, frames: 4, restyled: 240 },
	},
	'datatable-sort': {
		entry: 'part:datatable',
		what: 'A click on a DataTable header sorts it: only the drawn rows (one window, about 33 at 720px) are put in their new order. A new row costs two nodes and about two attribute reads; a row that stays drawn only gets its aria-rowindex written.',
		fixture: 'part=datatable',
		max: { rects: 4, styles: 4, sizes: 8, attrReads: 90, attrWrites: 48, nodes: 120, text: 60, frames: 4, restyled: 360 },
	},
	'view-table-edit': {
		entry: 'rule:86',
		what: 'One cell written in a table view: one cell redraws.',
		fixture: 'kind=table',
		max: { rects: 12, styles: 6, sizes: 6, attrReads: 6, attrWrites: 4, nodes: 4, text: 4, frames: 4, restyled: 40 },
	},
	'view-list-edit': {
		entry: 'rule:86',
		what: 'One value written in a list view: one row redraws (its fit-bar measures its own cells).',
		fixture: 'kind=list',
		max: { rects: 12, styles: 6, sizes: 6, attrReads: 6, attrWrites: 4, nodes: 4, text: 4, frames: 4, restyled: 40 },
	},
	'view-table-move': {
		entry: 'rule:86',
		what: 'A row moved, then the move undone, in a table view: the rows between its two places are reordered, nothing more.',
		fixture: 'kind=table',
		max: { rects: 4, styles: 4, sizes: 4, attrReads: 30, attrWrites: 30, nodes: 16, text: 16, frames: 4, restyled: 160 },
	},
	'view-list-move': {
		entry: 'rule:86',
		what: 'A row moved, then the move undone, in a list view: the rows between its two places are reordered and restyled, nothing more (no :has() rule restyling the page on each insert, SyncMark).',
		fixture: 'kind=list',
		max: { rects: 4, styles: 4, sizes: 4, attrReads: 30, attrWrites: 30, nodes: 16, text: 16, frames: 4, restyled: 60 },
	},
	'view-table-scroll': {
		entry: 'part:windowof',
		what: 'A table view scrolled down four times by 600px (RowWindow, rule 86): each step draws the rows that came into the window. About 100 getAttribute reads a step, from the rows drawn (rows take their columns from a CSS variable and aria values are strings, so Svelte skips its setter lookup).',
		fixture: 'kind=table',
		max: { rects: 16, styles: 8, sizes: 16, attrReads: 500, attrWrites: 10, nodes: 450, text: 40, frames: 8, restyled: 5200 },
	},
	'view-list-scroll': {
		entry: 'part:windowof',
		what: 'A list view scrolled down four times by 600px: each step draws the rows that came into the window, and only their tag lists measure (TagList). Only those rows are restyled.',
		fixture: 'kind=list',
		max: { rects: 200, styles: 52, sizes: 80, attrReads: 340, attrWrites: 10, nodes: 90, text: 40, frames: 8, restyled: 400 },
	},
	'list-fade-scroll': {
		entry: 'part:listfade',
		what: 'A ListPane scrolled down four times by 600px: listFade redraws the edge mask from the scroller alone, and the window swaps in only the rows that came into view.',
		fixture: 'part=listpane',
		max: { rects: 4, styles: 4, sizes: 48, attrReads: 170, attrWrites: 12, nodes: 120, text: 8, frames: 8, restyled: 400 },
	},
	'focus-glide': {
		entry: 'flourish:focus-glide',
		what: 'Tab three times along a row of buttons (installFocusGlide): each move measures the two controls and their scroller and plays one glide. The rest of the page (a docked list of every row) is never read.',
		fixture: 'part=kit',
		max: { rects: 8, styles: 48, sizes: 8, attrReads: 8, attrWrites: 12, nodes: 8, text: 4, frames: 4, restyled: 130 },
	},
	'segmented-switch': {
		entry: 'part:segmentedcontrol',
		what: 'Two clicks on a SegmentedControl (List → Table → Board): the chosen fill slides between two options and the label beside it changes. Nothing else on the page is touched.',
		fixture: 'part=kit',
		max: { rects: 32, styles: 44, sizes: 48, attrReads: 24, attrWrites: 56, nodes: 4, text: 4, frames: 4, restyled: 100 },
	},
	'dockpane-drag': {
		entry: 'part:dockpane',
		what: 'A DockPane edge dragged 100px in five moves: the pane takes each width and the list inside keeps its window (its rows are the same height, so none are added).',
		fixture: 'part=kit',
		max: { rects: 4, styles: 8, sizes: 50, attrReads: 10, attrWrites: 24, nodes: 4, text: 4, frames: 8, restyled: 60 },
	},
	'palette-typing': {
		entry: 'part:commandpalette',
		what: 'Five characters typed into an open CommandPalette that lists every row: each keystroke filters the list and puts the highlight at the top. Set for a windowed list (rule 86); the palette draws every match today.',
		fixture: 'part=palette',
		max: { rects: 4, styles: 4, sizes: 24, attrReads: 200, attrWrites: 80, nodes: 200, text: 8, frames: 4, restyled: 200 },
	},
}
