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
	'view-table-hover': {
		entry: 'part:copybutton',
		what: 'The pointer moved down a table view\'s No. column over ten rows: each cell it enters mounts a copy button and the one it left unmounts. The button\'s icon is drawn by ParasolIcon itself: through Iconify\'s component it would build about six more nodes and read one more attribute per button, over `built` and `attrReads`.',
		fixture: 'kind=table',
		max: { rects: 4, styles: 4, sizes: 4, attrReads: 52, attrWrites: 4, nodes: 310, built: 450, text: 4, frames: 4, restyled: 900 },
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
	'menu-open': {
		entry: 'part:installfocusfit',
		what: 'A menu opened with a click: the menu mounts, is placed and takes the focus, which shows no ring, so the focus ring is never measured. Measuring it while the menu animates in would ask for about 15 more frames, one per frame of the animation, and read styles and sizes on each.',
		fixture: 'part=menu',
		max: { rects: 44, styles: 120, sizes: 160, attrReads: 56, attrWrites: 16, nodes: 52, text: 4, frames: 8, restyled: 200 },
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
		what: 'Five characters typed into an open CommandPalette that lists every row: each keystroke filters the list, windowed (rule 86), and puts the highlight at the top. A list still at its top is not measured to put it there.',
		fixture: 'part=palette',
		max: { rects: 4, styles: 4, sizes: 8, attrReads: 20, attrWrites: 32, nodes: 110, text: 8, frames: 4, restyled: 40 },
	},
	'editor-enter': {
		entry: 'part:pageeditor',
		what: 'Enter, then Backspace, at the end of a list row in the middle of a long page: only the blocks beside the new row are restyled. A block’s gap keys on its own classes (editor-doc.css), never on a `+` rule, which restyles every later block on each insert.',
		fixture: 'part=editor',
		max: { restyled: 60 },
	},
}

/**
 * First-load budgets for the bench (first-load.spec.ts): a production build, brotli, an empty
 * cache, 10 Mbps down with a 40 ms round trip and the CPU 4x slower. One set per dataset, keyed by
 * its manifest's `version`, since the bytes depend on the data. A budget is what the bench does
 * today with room for noise: bytes a little over today's size, times over the median a CI runner
 * (for the fixture) or a laptop (for the full dataset) measures. Lower one whenever first load
 * gets faster, so it can't slip back.
 */
export type FirstLoad = {
	/** Navigation to the frame that first shows rows. */
	firstRowsMs: number
	/** Navigation to the frame that shows the view's answer to ↓, pressed as the first rows show. */
	keyAnsweredMs: number
	/** JS fetched before the first rows, as sent (brotli). */
	jsKB: number
	/**
	 * CSS fetched before the first rows, as sent (brotli): the entry stylesheet, which carries Light's and Dark's tokens
	 * only (every other theme is its own file, fetched when it is chosen). 65.6 KB in CI today, 94.3 KB with every theme in it.
	 * The 40 KB aim is out of reach of the themes alone: the Tailwind utilities, the components' CSS and the kit's other
	 * rules are about 33 KB of what's left.
	 */
	cssKB: number
	/**
	 * Style recalculation before the first rows, on the slowed CPU (`UpdateLayoutTree` in a Chromium trace). 77–93 ms
	 * today, with every theme in the entry CSS or without: rules for a theme that isn't shown cost little to match. The
	 * time goes on computing the custom properties of the page's own elements, not on the themes.
	 */
	styleMs: number
	/** Data files fetched before the first rows, as sent (brotli). */
	dataKB: number
	/** The longest main-thread task from navigation until the page settles. */
	longestTaskMs: number
	/**
	 * Navigation to the moment the last of the view's later parts is in (fetched while idle after
	 * the first rows): its menus and dialogs, toolbar panels, row pages and page editor (the
	 * `parasol:*` User Timing marks). The toasts, ⌘Z undo and the selection bar come with the rows.
	 */
	laterReadyMs: number
}

/**
 * The byte budgets in this file (KB) are loosened while new features land: each is about 10% over what CI measured in
 * December 2026, instead of a few KB. Bring them back to today's size with a little room in the next performance pass.
 * Times, counts and layout shift are unchanged.
 */
export const FIRST_LOAD: Record<string, FirstLoad> = {
	/** apps/bench/fixture, as CI runs it. */
	'bench fixture': { firstRowsMs: 3000, keyAnsweredMs: 3000, jsKB: 437, cssKB: 72, styleMs: 110, dataKB: 6, longestTaskMs: 1000, laterReadyMs: 3500 },
	/** The full dataset (BENCH_DATA_URL), measured on a laptop. */
	'bench v1-draft': { firstRowsMs: 11_000, keyAnsweredMs: 11_000, jsKB: 437, cssKB: 72, styleMs: 110, dataKB: 9600, longestTaskMs: 800, laterReadyMs: 12_000 },
}

/**
 * The most JS (KB as sent, brotli) a small app on the kit fetches for each entry point on its own
 * (entry-js.spec.ts, perf/entry-apps): `first` by the frame that first shows its result, `settled`
 * once the page has settled, with what loads later while the browser is idle. `first` is today's
 * size with a little room (it moves a few KB with when the browser goes idle), and so is `settled`.
 * A package that starts pulling in another fails it.
 */
export const ENTRY_JS: Record<string, { first: number; settled: number }> = {
	/**
	 * ViewHost showing a table over a MemorySource. It doesn't import the loader (load-rows); its growth
	 * with rows in parts is mostly sorts and searches that take in each part rather than starting again
	 * (core/query.ts) and grouped rows placed by position (core/group-places.ts). CI measured 291.9 and
	 * 612.5 KB (ProseMirror's model is a chunk of its own, see page-editor.ts).
	 */
	table: { first: 320, settled: 675 },
	/**
	 * The same table with a row's page open: measured 612.5 and 624.7 KB. `first` is the table's
	 * settled size, as the table fetches the page's parts while idle.
	 */
	'table with a page': { first: 675, settled: 690 },
	/** PageEditor alone, with a code block (so the highlighter and one grammar count): measured 308.4 and 337.5 KB. */
	editor: { first: 340, settled: 370 },
}

/**
 * First-load budgets for the landing page (apps/site, site-load.spec.ts), measured as the bench's
 * are (production build, brotli, empty cache, 10 Mbps, 40 ms, CPU 4x slower), once per window
 * (perf/first-load.ts WINDOWS). Times are about twice the median a laptop measures, for a slower
 * CI runner; bytes are today's with a little room, so growth fails. Layout shift is CLS's "good"
 * line divided by ten. Lower one whenever the page gets faster or smaller.
 */
export type SiteLoad = {
	/** Navigation to the headline's paint (Element Timing), and to first contentful paint. */
	headlineMs: number
	fcpMs: number
	/** Navigation to the largest contentful paint (the hero's still picture). */
	lcpMs: number
	/** Navigation to the frame where the live demo has replaced the still (`#hero[data-live]`). */
	liveMs: number
	/** Layout shift from navigation until 2 s after the live demo took over, every shift summed. */
	shift: number
	/** Everything fetched before the demo's first file is requested (HTML, page CSS, still, the page's script, its font files), as sent. */
	pageKB: number
	/** The demo's JS and CSS, as sent (brotli). */
	appKB: number
}

export const SITE_LOAD: Record<'desktop' | 'phone', SiteLoad> = {
	/**
	 * A laptop measures 340 ms to the headline and LCP (the still), 2.1 s to live, no shift, 189 KB before the demo, 739 KB
	 * of demo code. Of the 189 KB, the page's two font files are 139 KB. CI now measures 317.2 KB before the demo: a third
	 * font file (Bold, 71.5 KB) and the tooltip's chunk (27.8 KB) load first.
	 */
	desktop: { headlineMs: 450, fcpMs: 450, lcpMs: 500, liveMs: 3500, shift: 0.01, pageKB: 350, appKB: 760 },
	/**
	 * A laptop measures 360 ms to the headline and LCP, 1.8 s to live, no shift, 173 KB before the demo (fonts 139 KB), 734 KB
	 * of demo code. CI now measures 285.4 KB before the demo, for the same reason as desktop.
	 */
	phone: { headlineMs: 450, fcpMs: 450, lcpMs: 500, liveMs: 3000, shift: 0.01, pageKB: 315, appKB: 745 },
}

/**
 * The landing page read to the end (site-load.spec.ts): each live section mounts as it nears the
 * window, so this is the whole page's weight once every one has loaded, as sent (brotli), and the
 * layout shift summed over the whole scroll. Same build and window as SITE_LOAD, unthrottled.
 */
export type SiteScroll = {
	/** Everything the page fetched by the time the last section mounted. */
	totalKB: number
	/** Layout shift from navigation to the end of the scroll, every shift summed. */
	shift: number
}

export const SITE_SCROLL: Record<'desktop' | 'phone', SiteScroll> = {
	// Measured 1,966 KB and 1,157 KB with five of the six sections built (the icons cell still a placeholder); most of it is the Database demo's artwork images. About 10% headroom.
	// CI now measures 1,916.8 KB and 1,343.2 KB.
	desktop: { totalKB: 2150, shift: 0.01 },
	phone: { totalKB: 1480, shift: 0.01 },
}
