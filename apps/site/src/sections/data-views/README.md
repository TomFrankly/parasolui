# Data views section

The landing page's "Tables, boards, lists, and more": Parasol Bench's data in a live `ViewHost`,
with a centered switcher above it of five layouts, each the kit's own layout icon and name
(`SegmentedControl` with the icons from `LAYOUTS`): Table, Board, Gallery, List, Calendar.

## Data

The toolbar starts with a **Dataset** menu (a kit `Select`) of the bench's collections, named as
the bench names one of their rows (Artwork, Book, Earthquake, Person, Place, Video, …), then
**Load all rows** (a kit `Checkbox`) and the row count ("100 of 5,000 rows"): `DatasetBar.svelte`
and `datasets.svelte.ts`.

- Nothing is fetched until the section mounts (as it nears the window); it starts on Artwork.
- A dataset shows its first 100 rows. It fetches its first part for them (`partRows` in the
  bench's index.json: 500 artworks, 1,000 books, 10,000 earthquakes) or its one file.
- Load all rows shows every row, fetching the other parts then, with a count as they come in. It
  is hidden in a box under 600px wide (a phone), and turns off when the dataset changes. Turned
  off, only the first part stays in memory.
- The rows are read with the bench's own schema and loader (`apps/bench/src/lib/schema.ts`,
  `loadRows` in `bench-files.ts`, which the bench's Store uses too). Links to other collections
  are left out. The views are the bench's starters for the collection where it has one of a
  layout, plain ones where it doesn't; a calendar for a dataset with no date says so (the kit's
  empty calendar).
- Where the data is: `SITE_DATA_URL`, else `BENCH_DATA_URL`, else `apps/bench/data`
  (vite.config.ts, `benchDatasets`). The dev server serves a folder at `/bench-data`. A build
  needs an `https://` address (the bench's data host, whose CORS lets in only the bench's own
  origin, so the landing must be served from it). Without one, or when the data can't be fetched,
  the section shows the Database demo's 95 artworks (`artworks.ts`, loaded only then).
- A row's page is the bench's (`PageSource` in `apps/bench/src/lib/page-source.ts`, with
  `PageTexts` and `page.ts`): nothing is fetched for it until it opens. Then its page text comes
  in (one file per 50 rows: about 155 KB brotli for artworks, 15–20 KB for books and videos), and a
  book's full text after it (median 380 KB, about 130 KB brotli; the biggest is 10 MB). A video's
  page shows its still with a play button; YouTube's player (youtube-nocookie.com) loads only
  when it's clicked, pauses once scrolled far away, and goes back to its card after a minute there.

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
helpers), `@parasolui/ui/desktop` (`DesktopShell`, `SegmentedControl`), `@parasolui/ui/select`,
`@parasolui/ui/checkbox`, the bench's `schema.ts` and `bench-files.ts`, and (only as the fallback)
the Database demo's `artworks.json` and pictures (read, not copied). The heavy part is the views runtime (about 385 KB
brotli in a build); the hero's Database demo loads the same chunks first, so on the page this
section adds about 10 KB brotli (its own chunk, most of it the bench's schema, and CSS; the fallback artworks are a chunk of their own, fetched only when used). Each layout's code loads when it is first shown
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
