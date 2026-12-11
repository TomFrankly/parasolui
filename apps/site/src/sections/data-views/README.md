# Data views section

The landing page's "Tables, boards, lists, and more": the Database demo's 95 artworks in a live
`ViewHost`, with a centered switcher above it of five layouts, each the kit's own layout icon and
name (`SegmentedControl` with the icons from `LAYOUTS`): Table, Board, Gallery, List, Calendar.

- **Table**: title, image, artist, date, department, type, century, medium, place; each value on
  one line.
- **Board**: grouped by Department (ten columns, sideways scroll), sorted by year; cards drag
  between columns.
- **Gallery**: medium cards with the picture as cover.
- **List**: the museum's highlights first, a thumbnail on each row.
- **Calendar**: by a **Visit** date. The artworks carry a year, never a day, so nothing about them
  can sit on a calendar honestly. Visit is a plan for seeing them, not a fact about them: 13 of the
  artworks the museum lists as on view get a day from today to 23 days on, at most two a day
  (`PLAN` in `artworks.ts`). Every other row has no Visit; any row's can be set, or dragged to
  another day.

The view keeps the compact toolbar (search and Settings, which holds Layout, Properties, Filter,
Sort and Group), so rows really sort, filter and search; a click opens a row's page in a side peek
(a stacked page on a phone). A layout picked in Settings moves the switcher too. A box narrower
than 600px starts on the Gallery; under 480px (a container query) the switcher is a kit `Select`
whose button shows the current layout's icon and name, at the same strip height.

The switcher's strip carries `data-section-controls`, apart from the view below it, so a page that
freezes the view on a phone can keep the switcher working.

Keys act only while focus is in the section (`strayKeys={false}`, `paneId=""`); there is no app
action registry, so nothing else listens. The whole section sits in an embedded `DesktopShell`, so
the switcher's tooltips and the view's menus and panels stay inside the box.

## Size

Fills its container. Made for 1120 × 560 (348 × 480 on a phone).

## Imports

`@parasolui/views` (`ViewHost`, `MemorySource`, `LAYOUTS`), `@parasolui/views/core` (view
helpers), `@parasolui/ui/desktop` (`DesktopShell`, `SegmentedControl`), `@parasolui/ui/select` and the Database demo's
`artworks.json` and pictures (read, not copied). The heavy part is the views runtime (about 385 KB
brotli in a build); the hero's Database demo loads the same chunks first, so on the page this
section adds about 2.5 KB (its own chunk and CSS). Each layout's code loads when it is first shown
(hovering a switcher button starts it). The page loads `kit.css`; the section doesn't.

## Kit gaps found

- The Calendar doesn't fit a phone: its bar (sidebar toggle, title, Month / Week / 3 days / Day,
  Today, ‹ ›) needs about 377px and is cut at 346, and the month grid has a 480px minimum width, so
  it scrolls sideways under that.
- A `MemorySource` row value that is `undefined` (a key present with no value) shows as the text
  "undefined" on a card; leaving the key out shows nothing, which is what `artworks.ts` does.

## Dev harness

`dev.html` mounts the section in a box of its size:
`http://localhost:5880/src/sections/data-views/dev.html`, with `?theme=dark` or any kit theme id
(`?theme=nordDark`).
