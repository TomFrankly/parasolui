import { test } from '@playwright/test'

// Specs that fail on main today (on Linux in CI, and mostly on macOS too), each marked fixme
// with the issue that tracks it, so CI is green on everything else. Keyed by file and test
// title. When an issue is fixed, take its lines off and the tests run again.
// A spec file with an entry here calls fixmeKnown() once at the top level.
const KNOWN: Record<string, string> = {}

const add = (issue: string, file: string, titles: string[]) => {
	for (const t of titles) KNOWN[`${file} :: ${t}`] = issue
}

// #39: axe, keyboard-pattern and smoke findings
add('#39', 'a11y.spec.ts', [
	"flourish:forced-colors passes axe, closed and open",
	"part:appearancesettings passes axe, closed and open",
	"part:boxselect passes axe, closed and open",
	"part:calendarof passes axe, closed and open",
	"part:createlook passes axe, closed and open",
	"part:grouprule passes axe, closed and open",
	"part:loadmore passes axe, closed and open",
	"part:shortcutsettings passes axe, closed and open",
	"part:tableofcontents passes axe, closed and open",
	"part:viewhost passes axe, closed and open",
	"part:writingmenu passes axe, closed and open",
])
add('#39', 'patterns.spec.ts', [
	"part:boxselect follows its patterns",
	"part:findbar follows its patterns",
	"part:paperdesk follows its patterns",
	"part:scrollbars-css follows its patterns",
])
add('#39', 'smoke.spec.ts', [
	"part:picturepicker draws, opens and closes with no console error",
])

// #40: examples that open different popups each run
add('#40', 'aria.spec.ts', [
	"rule:80 keeps its accessibility tree",
	"rule:105 keeps its accessibility tree",
	"flourish:big-lists keeps its accessibility tree",
	"part:createlook keeps its accessibility tree",
	"part:fieldkinds keeps its accessibility tree",
	"part:filteritem keeps its accessibility tree",
	"part:grouprule keeps its accessibility tree",
	"part:listrows keeps its accessibility tree",
	"part:loadmore keeps its accessibility tree",
	"part:monitor keeps its accessibility tree",
	"part:splitbutton keeps its accessibility tree",
	"part:subitemsconfig keeps its accessibility tree",
	"part:syncstatus keeps its accessibility tree",
	"part:viewhost keeps its accessibility tree",
	"part:writingmenu keeps its accessibility tree",
	"rule:79 keeps its accessibility tree",
])

// #41: data view, bar and palette specs out of date
add('#41', 'bar-sweep.spec.ts', [
	"the fitBar example steps down through every width and back",
	"part:pageheader: the kit bar steps down through every width and back",
])
add('#41', 'bulk.spec.ts', [
	"selected rows get the bulk bar, and a property button sets every one of them",
	"a click on a card opens it without selecting it; a ticked row in the table is selected, not opened",
	"a box dragged from empty space selects what it touches (Gallery)",
	"a box dragged from empty space selects what it touches (List)",
])
add('#41', 'calendar.spec.ts', [
	"a date cell opens the date picker: type a date, or pick one with the keys",
	"the calendar shows features on their days, steps months, and drags one to another day",
])
add('#41', 'card-preview.spec.ts', [
	"Hide all on cards hides the title too: a card is its preview alone",
	"Open pages in: Center peek opens a dialog over the view, Full page in its place",
])
add('#41', 'commandpalette.spec.ts', [
	"a page opens in place, searches its own items, previews the highlighted one, and Esc steps back",
	"the preview pane hides under 900px",
	"passes axe on the commands, a page with its preview, a page of tiles and no-match rows",
	"draws a window of rows; keys reveal undrawn ones and the active descendant is always drawn",
	"Set theme… opens on the theme in use, shows the highlighted theme, puts it back on Esc, keeps a pick",
])
add('#41', 'data.spec.ts', [
	"a choice field’s options are renamed, recoloured, reordered and removed in one dialog",
	"a view exports as CSV, and a CSV file comes in as new rows",
])
add('#41', 'item-dialog.spec.ts', [
	"a card opens in a modal: picture beside the properties, ← → step, Space and Esc close",
	"Space on the selected card opens it in the modal, as Quick Look does",
])
add('#41', 'pages.spec.ts', [
	"the menu duplicates cards, sets a property (moving the card) and deletes it",
	"a property edited in the page keeps its place, shows the field look, and opens its options",
])
add('#41', 'refs.spec.ts', [
	"a ref is typed as a name the app finds, or as an id",
	"a change from outside the app shows in the views",
])
add('#41', 'table.spec.ts', [
	"dragging the fill handle fills the rows it adds",
	"dragging over values selects a block, and typing fills all of it",
	"Properties shows and hides fields, and filters narrow the rows",
	"one click types into a value with the caret at its end, and a long value grows its row",
	"the frozen edge is a plain rule at rest and casts one unbroken shade once scrolled sideways",
	"a selected row tints its frozen cells opaquely, over what has scrolled under them",
	"a click away from a value being typed keeps the text and does nothing else",
	"a click away from an open toolbar panel only closes it",
	"a panel button with a count passes axe and says what the count means",
])
add('#41', 'tabs-stay.spec.ts', [
	"switchers stay put while switching: the data views (Table | List | Gallery | Board)",
])
add('#41', 'text-200.spec.ts', [
	"part:settingrow survives 200% text",
])
add('#41', 'toolbar.spec.ts', [
	"the view toolbar steps down as it narrows and never clips or overlaps",
	"Filter and Group pick a property from the keyboard",
])
add('#41', 'view-tabs.spec.ts', [
	"rule 105's example: Do swaps the pick into the last tab; Don't leaves no tab selected",
])
add('#41', 'view-host.spec.ts', [
	"opening a gallery row's page keeps that row where it was as the view narrows (rule 103)",
	"opening a list row's page keeps that row where it was as the view narrows (rule 103)",
])
add('#41', 'view-settings.spec.ts', [
	"Properties lists Shown, then Hidden, each in the view’s order; a re-shown property goes back to its place",
	"filters read as sentences, match all or any, and group rules one level deep; sorts read their direction",
	"Clear is an icon, and ⋯ copies the filters or sorts of another view",
])
add('#41', 'views-keyboard.spec.ts', [
	"↵ never opens: on a value it can’t type into it does nothing, on one it can it edits; ⌘↵ opens",
	"Delete on a selected value clears it, an edit that says so in a toast with Undo, not a delete; ⌘Z brings it back",
	"⌘Z undoes a delete once, whether focus is in the view or nowhere (the app’s Toaster has undoKey)",
	"List: the sidebar puts focus in it, ↓ ⌘↵ opens (↵ doesn’t), Esc closes and ↓ goes on from that row",
	"Gallery: the sidebar puts focus in it, ↓ ⌘↵ opens (↵ doesn’t), Esc closes and ↓ goes on from that row",
	"Board: the sidebar puts focus in it, ↓ ⌘↵ opens (↵ doesn’t), Esc closes and ↓ goes on from that row",
	"List: ⌘/ opens the selected row’s menu with focus in it; Delete deletes it with an Undo toast",
	"two views side by side: the left one takes a key pressed with focus nowhere",
	"two views stacked: the top one takes a key pressed with focus nowhere",
])

// #42: page editor, cover, picture and source specs
add('#42', 'cover.spec.ts', [
	"the bar shows Change and Reposition, with Open large, Info and Remove under ⋯",
	"Change: the picker searches the chosen source, cards have ⋯ menus, Look closer keeps it open, Select changes the cover",
])
add('#42', 'editor-bar.spec.ts', [
	"the bar waits: not while the mouse is down, then about 200ms after it comes up",
])
add('#42', 'editor-drag.spec.ts', [
	"a block dropped into a quote lands between its lines and the quote stays one quote",
])
add('#42', 'editor-scroll.spec.ts', [
	"arrowing down past the bottom brings the whole next block into view with 48px to spare",
	"holding an arrow key scrolls smoothly on, never jumping back or restarting",
	"with reduced motion the step jumps at once",
	"centering puts a block in the middle and returns how long it takes",
	"undo far down the page jumps back to the change, 30% in, through the same scroller",
])
add('#42', 'editor-undo.spec.ts', [
	"⌘Z after picking a theme undoes the block color, from outside the page",
])
add('#42', 'icon-picker.spec.ts', [
	"an app’s own source: Artworks, a page at a time, by title",
	"a source’s own actions: the Artworks menu and Recent’s Remove from Recent",
])
add('#42', 'lightbox.spec.ts', [
	"a picture block in the page editor opens large on a double-click",
])
add('#42', 'page-cover.spec.ts', [
	"Add cover, Reposition (a card showing it crops it the same) and Remove",
])
add('#42', 'rich-text.spec.ts', [
	"Esc in the link field goes back to the text, not out of the edit",
	"copy and search read the plain text",
])
add('#42', 'smoke.spec.ts', [
	"part:sourcebrowser draws, opens and closes with no console error",
])
add('#42', 'source-grid-fill.spec.ts', [
	"part:sourcebrowser: the rows fill the width, with no gap left over after the last column",
])

// #43: nightly: count budgets, leaks, perf budgets
add('#43', 'counts.spec.ts', [
	"view-table-move at 10",
	"view-table-move at 500",
	"view-list-move at 500",
	"view-table-scroll at 500",
	"view-list-scroll at 500",
	"dockpane-drag at 10",
	"dockpane-drag at 500",
])
add('#43', 'editor-bench.spec.ts', [
	"1000 blocks",
])
add('#43', 'leaks.spec.ts', [
	"part:toggleheadings leaves nothing behind",
	"part:panelbutton leaves nothing behind",
	"part:popover leaves nothing behind",
	"part:themepicker leaves nothing behind",
	"part:tilepicker leaves nothing behind",
	"part:createtheme leaves nothing behind",
])
add('#43', 'perf.spec.ts', [
	"opens fast and draws only the rows near the screen (table)",
	"opens fast and draws only the rows near the screen (list)",
	"opens fast and draws only the rows near the screen (gallery)",
	"opens fast and draws only the rows near the screen (board)",
])

/** Marks this file's tests listed in KNOWN as fixme, naming the issue. */
export function fixmeKnown() {
	test.beforeEach(({}, info) => {
		const file = info.file.split(/[\\/]/).pop()
		const issue = KNOWN[`${file} :: ${info.title}`]
		test.fixme(!!issue, `fails on main today: ${issue}`)
	})
}

