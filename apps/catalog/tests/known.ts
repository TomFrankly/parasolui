import { test } from '@playwright/test'

/**
 * Tests known to fail, keyed by spec file and title, each with the issue that tracks it. A spec
 * file with an entry calls markKnown() once at the top level. `fails` entries run as test.fail,
 * so the run fails once one passes; `flaky` ones are skipped, and run in the nightly known job.
 * known-reporter.ts fails a run that lists a key no test has.
 */
export type Known = { issue: string; flaky: boolean }
export const KNOWN = new Map<string, Known>()

export const knownKey = (file: string, title: string) => `${file.split(/[\\/]/).pop()} :: ${title}`

const fails = (issue: string, file: string, titles: string[]) => {
	for (const title of titles) KNOWN.set(knownKey(file, title), { issue, flaky: false })
}
const flaky = (issue: string, file: string, titles: string[]) => {
	for (const title of titles) KNOWN.set(knownKey(file, title), { issue, flaky: true })
}

fails('#39', 'a11y.spec.ts', [
	"part:appearancesettings passes axe, closed and open",
	"part:baredges passes axe, closed and open",
	"part:boxselect passes axe, closed and open",
	"part:createlook passes axe, closed and open",
	"part:grouprule passes axe, closed and open",
	"part:shortcutsettings passes axe, closed and open",
	"part:tableofcontents passes axe, closed and open",
	"part:viewhost passes axe, closed and open",
	"part:writingmenu passes axe, closed and open",
])
fails('#39', 'a11y.spec.ts', [
	"flourish:big-lists passes axe, closed and open",
	"part:hemingway passes axe, closed and open",
])
fails('#39', 'patterns.spec.ts', [
	"part:baredges follows its patterns",
	"part:boxselect follows its patterns",
	"part:findbar follows its patterns",
	"flourish:forced-colors follows its patterns",
	"part:chattoolcall follows its patterns",
	"part:pagedsource follows its patterns",
	"part:picturepicker follows its patterns",
	"part:viewhost follows its patterns",
])
fails('#39', 'smoke.spec.ts', [
	"part:picturepicker draws, opens and closes with no console error",
])
flaky('#39', 'a11y.spec.ts', [
	"flourish:forced-colors passes axe, closed and open",
	"part:calendarof passes axe, closed and open",
])
flaky('#39', 'patterns.spec.ts', [
	"part:paperdesk follows its patterns",
	"part:scrollbars-css follows its patterns",
])
fails('#40', 'aria.spec.ts', [
	"rule:80 keeps its accessibility tree",
	"rule:105 keeps its accessibility tree",
	"part:monitor keeps its accessibility tree",
])
fails('#41', 'bar-sweep.spec.ts', [
	"part:pageheader: the kit bar steps down through every width and back",
])
// Passes some runs and fails others, so it waits in the nightly known job instead.
flaky('#41', 'bar-sweep.spec.ts', [
	"the fitBar example steps down through every width and back",
])
fails('#41', 'bulk.spec.ts', [
	"selected rows get the bulk bar, and a property button sets every one of them",
	"a click on a card opens it without selecting it; a ticked row in the table is selected, not opened",
	"a box dragged from empty space selects what it touches (Gallery)",
	"a box dragged from empty space selects what it touches (List)",
])
fails('#41', 'calendar.spec.ts', [
	"a date cell opens the date picker: type a date, or pick one with the keys",
	"the calendar shows features on their days, steps months, and drags one to another day",
])
fails('#41', 'card-preview.spec.ts', [
	"Hide all on cards hides the title too: a card is its preview alone",
])
fails('#41', 'commandpalette.spec.ts', [
	"draws a window of rows; keys reveal undrawn ones and the active descendant is always drawn",
	"Set theme… opens on the theme in use, shows the highlighted theme, puts it back on Esc, keeps a pick",
])
fails('#41', 'data.spec.ts', [
	"a choice field’s options are renamed, recolored, reordered and removed in Edit property",
	"a view exports as CSV, and a CSV file comes in as new rows",
])
fails('#41', 'item-dialog.spec.ts', [
	"a card opens in a modal: picture beside the properties, ← → step, Space and Esc close",
	"Space on the selected card opens it in the modal, as Quick Look does",
])
fails('#41', 'pages.spec.ts', [
	"the menu duplicates cards, sets a property (moving the card) and deletes it",
	"a property edited in the page keeps its place, shows the field look, and opens its options",
])
fails('#41', 'refs.spec.ts', [
	"a change from outside the app shows in the views",
])
fails('#41', 'table.spec.ts', [
	"dragging over values selects a block, and typing fills all of it",
	"Properties shows and hides fields, and filters narrow the rows",
	"one click types into a value with the caret at its end, and a long value grows its row",
	"the frozen edge is a plain rule at rest and casts one unbroken shade once scrolled sideways",
	"a selected row tints its frozen cells opaquely, over what has scrolled under them",
	"a click away from a value being typed keeps the text and does nothing else",
	"a click away from an open toolbar panel only closes it",
	"a panel button with a count passes axe and says what the count means",
])
fails('#41', 'tabs-stay.spec.ts', [
	"switchers stay put while switching: the data views (Table | List | Gallery | Board)",
])
fails('#41', 'text-200.spec.ts', [
	"part:settingrow survives 200% text",
])
fails('#41', 'toolbar.spec.ts', [
	"the view toolbar steps down as it narrows and never clips or overlaps",
	"Filter and Group pick a property from the keyboard",
])
fails('#41', 'view-host.spec.ts', [
	"opening a list row's page keeps that row where it was as the view narrows (rule 103)",
])
fails('#41', 'view-settings.spec.ts', [
	"Properties lists Shown, then Hidden, each in the view’s order; a re-shown property goes back to its place",
	"filters read as sentences, match all or any, and group rules one level deep; sorts read their direction",
	"Clear is an icon, and ⋯ copies the filters or sorts of another view",
])
fails('#41', 'views-keyboard.spec.ts', [
	"↵ never opens: on a value it can’t type into it does nothing, on one it can it edits; ⌘↵ opens",
	"Gallery: the sidebar puts focus in it, ↓ ⌘↵ opens (↵ doesn’t), Esc closes and ↓ goes on from that row",
	"Board: the sidebar puts focus in it, ↓ ⌘↵ opens (↵ doesn’t), Esc closes and ↓ goes on from that row",
	"two views side by side: the left one takes a key pressed with focus nowhere",
	"two views stacked: the top one takes a key pressed with focus nowhere",
])
flaky('#41', 'refs.spec.ts', [
	"a ref is typed as a name the app finds, or as an id",
])
flaky('#41', 'view-host.spec.ts', [
	"opening a gallery row's page keeps that row where it was as the view narrows (rule 103)",
])
flaky('#41', 'views-keyboard.spec.ts', [
	"List: the sidebar puts focus in it, ↓ ⌘↵ opens (↵ doesn’t), Esc closes and ↓ goes on from that row",
	"List: ⌘/ opens the selected row’s menu with focus in it; Delete deletes it with an Undo toast",
	"Delete on a selected value clears it, an edit that says so in a toast with Undo, not a delete; ⌘Z brings it back",
	"⌘Z undoes a delete once, whether focus is in the view or nowhere (the app’s Toaster has undoKey)",
])
fails('#42', 'smoke.spec.ts', [
	"part:sourcebrowser draws, opens and closes with no console error",
	"part:sourcebrowser fits the docs column",
	"part:sourcebrowser fits the docs column on a phone",
])
fails('#42', 'cover.spec.ts', [
	"the bar shows Change and Reposition, with Open large, Info and Remove under ⋯",
	"Change: the picker searches the chosen source, cards have ⋯ menus, Look closer keeps it open, Select changes the cover",
])
fails('#42', 'editor-bar.spec.ts', [
	"the bar waits: not while the mouse is down, then about 200ms after it comes up",
])
fails('#42', 'editor-drag.spec.ts', [
	"a block dropped into a quote lands between its lines and the quote stays one quote",
])
fails('#42', 'editor-scroll.spec.ts', [
	"arrowing down past the bottom brings the whole next block into view with 48px to spare",
	"holding an arrow key scrolls smoothly on, never jumping back or restarting",
	"with reduced motion the step jumps at once",
	"centering puts a block in the middle and returns how long it takes",
	"undo far down the page jumps back to the change, 30% in, through the same scroller",
])
fails('#42', 'editor-undo.spec.ts', [
	"⌘Z after picking a theme undoes the block color, from outside the page",
])
fails('#42', 'icon-picker.spec.ts', [
	"an app’s own source: Artworks, a page at a time, by title",
	"a source’s own actions: the Artworks menu and Recent’s Remove from Recent",
])
fails('#42', 'lightbox.spec.ts', [
	"a picture block in the page editor opens large on a double-click",
])
fails('#42', 'page-cover.spec.ts', [
	"Add cover, Reposition (a card showing it crops it the same) and Remove",
])
fails('#42', 'source-grid-fill.spec.ts', [
	"part:sourcebrowser: the rows fill the width, with no gap left over after the last column",
])
fails('#43', 'counts.spec.ts', [
	"view-table-move at 10",
	"view-table-move at 500",
	"view-list-move at 500",
	"view-table-scroll at 500",
	"view-list-scroll at 500",
	"dockpane-drag at 10",
	"dockpane-drag at 500",
])
fails('#43', 'editor-bench.spec.ts', [
	"1000 blocks",
])
fails('#43', 'leaks.spec.ts', [
	"part:panelbutton leaves nothing behind",
	"part:popover leaves nothing behind",
	"part:themepicker leaves nothing behind",
	"part:tilepicker leaves nothing behind",
	"part:createtheme leaves nothing behind",
])
flaky('#43', 'leaks.spec.ts', [
	"part:toggleheadings leaves nothing behind",
	"part:viewhost leaves nothing behind",
	"part:writingstatus leaves nothing behind",
])
flaky('#43', 'perf.spec.ts', [
	"opens fast and draws only the rows near the screen (table)",
	"opens fast and draws only the rows near the screen (list)",
	"opens fast and draws only the rows near the screen (gallery)",
	"opens fast and draws only the rows near the screen (board)",
])
fails('#56', 'aria.spec.ts', [
	"part:connection keeps its accessibility tree",
	"part:shelltooltiphost keeps its accessibility tree",
])
flaky('#57', 'patterns.spec.ts', [
	"part:splitpane follows its patterns",
	"part:sidebar follows its patterns",
	"rule:84 follows its patterns",
])
fails('#89', 'patterns.spec.ts', [
	"part:rovingtoolbar follows its patterns",
	"flourish:big-lists follows its patterns",
	"part:calendarof follows its patterns",
	"part:fieldkinds follows its patterns",
	"part:filteritem follows its patterns",
	"part:graphof follows its patterns",
	"part:grouprule follows its patterns",
	"part:listrows follows its patterns",
	"part:listtoolbar follows its patterns",
	"part:loadmore follows its patterns",
	"part:pageheader follows its patterns",
	"part:sortonceitems follows its patterns",
	"part:subgroup follows its patterns",
	"part:subitemsconfig follows its patterns",
	"part:syncstatus follows its patterns",
])
fails('#63', 'aria.spec.ts', [
	"flourish:big-lists keeps its accessibility tree",
	"part:calendarof keeps its accessibility tree",
	"part:fieldkinds keeps its accessibility tree",
	"part:filteritem keeps its accessibility tree",
	"part:graphof keeps its accessibility tree",
	"part:grouprule keeps its accessibility tree",
	"part:listrows keeps its accessibility tree",
	"part:loadmore keeps its accessibility tree",
	"part:pagedsource keeps its accessibility tree",
	"part:sortonceitems keeps its accessibility tree",
	"part:subgroup keeps its accessibility tree",
	"part:subitemsconfig keeps its accessibility tree",
	"part:syncstatus keeps its accessibility tree",
	"part:viewhost keeps its accessibility tree",
])

// Grouped views on CI's slow runner: one change to the view costs more than the load tier allows a part.
// (Issues of three digits are written in full: `#372` alone reads as a color to the checks.)
flaky('TomFrankly/parasolui#372', 'load-rows.spec.ts', [
	"matrix: table, grouped by a number: no long task while the rest come, and not much slower than ungrouped",
	"matrix: table, grouped by a relation: no long task while the rest come, and not much slower than ungrouped",
	"matrix: table, grouped by a multi-choice, a row's page open: no long task while the rest come, and not much slower than ungrouped",
	"matrix: table, grouped by a date, a row's page open: no long task while the rest come, and not much slower than ungrouped",
	"matrix: list, grouped by a number: no long task while the rest come, and not much slower than ungrouped",
	"matrix: list, grouped by a relation: no long task while the rest come, and not much slower than ungrouped",
	"matrix: board, grouped by a number: no long task while the rest come, and not much slower than ungrouped",
	"matrix: board, grouped by a number, a row's page open: no long task while the rest come, and not much slower than ungrouped",
	"matrix: board, grouped by a multi-choice: no long task while the rest come, and not much slower than ungrouped",
	"matrix: board, grouped by a relation: no long task while the rest come, and not much slower than ungrouped",
	"matrix: board, grouped by a choice, a row's page open: no long task while the rest come, and not much slower than ungrouped",
	"matrix: board, grouped by a relation, a row's page open: no long task while the rest come, and not much slower than ungrouped",
])
// Each part regroups every row: grouped loads take over twice the ungrouped time on CI's slow runner.
flaky('TomFrankly/parasolui#345', 'load-rows.spec.ts', [
	"matrix: table, grouped by a number, a row's page open: no long task while the rest come, and not much slower than ungrouped",
	"matrix: table, grouped by a relation, a row's page open: no long task while the rest come, and not much slower than ungrouped",
	"matrix: list, grouped by a number, a row's page open: no long task while the rest come, and not much slower than ungrouped",
	"matrix: list, grouped by a relation, a row's page open: no long task while the rest come, and not much slower than ungrouped",
	"against at once: table, grouped by a choice and sorted: in parts no slower than at once, with no long task once the first rows show",
	"against at once: table, grouped by a multi-choice and sorted: in parts no slower than at once, with no long task once the first rows show",
])
// Each slow part re-sorts and redraws a table scrolled down: 16 to 36 tasks of 50 to 110 ms on CI's
// slow runner, over the blocking total on some runs. Flaky: it passes on others.
flaky('TomFrankly/parasolui#345', 'load-rows.spec.ts', [
	"rows sorted in above the screen leave the first row seen where it is, with no long task: parts arriving slow",
])

// A board with sub-groups: one change to it costs 155 to 330 ms on CI's slow runner. Flaky, not
// fails: each passes on some CI runs.
flaky('TomFrankly/parasolui#343', 'load-rows.spec.ts', [
	"against at once: board, sub-grouped by a multi-choice: in parts no slower than at once, with no long task once the first rows show",
	"against at once: board, sub-grouped by a choice: in parts no slower than at once, with no long task once the first rows show",
])
// A searched table: one change to it searches the whole collection again, 123 ms at 4x on a fast
// laptop, over 400 ms on CI's slow runner, and a garbage collection can land in a part. Flaky: it
// passes on some CI runs.
flaky('TomFrankly/parasolui#374', 'load-rows.spec.ts', [
	"100,000 rows in parts, searched: no long task once the first rows show",
])

/** E2E_KNOWN=run runs known tests as plain tests; E2E_KNOWN=only also leaves out every other test. */
export const knownMode = process.env.E2E_KNOWN ?? ''

/** The config's grep for E2E_KNOWN=only: one pattern per known test. */
export const knownGrep = () =>
	[...KNOWN.keys()].map((key) => {
		const [file, title] = key.split(' :: ')
		const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
		return new RegExp(`${escape(file)} .*${escape(title)}$`)
	})

/** Marks this file's known tests: `fails` as test.fail, `flaky` as fixme. */
export function markKnown() {
	test.beforeEach(({}, info) => {
		const known = knownMode ? undefined : KNOWN.get(knownKey(info.file, info.title))
		if (known?.flaky) info.fixme(true, `flaky: ${known.issue}`)
		else if (known) info.fail(true, `known failure: ${known.issue}`)
	})
}
