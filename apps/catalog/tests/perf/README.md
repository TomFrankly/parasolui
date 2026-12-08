# Scroll bench

`scroll-bench.mjs` measures how the catalog's data views scroll and load, in real Chrome (headless,
`channel: 'chrome'`), under CDP CPU throttling. It only needs `playwright`, so it can measure any
branch's dev server, including a branch that doesn't have this file.

## Run it

Start the branch's catalog dev server (from `apps/catalog` in that worktree, `PORT=<port> npx vite`),
with the museum data in place (`scripts/museum/fetch.mjs`, or `MUSEUM_DIR`), then, from any Parasol UI
checkout, measure `main` and the branch and compare them:

```sh
node apps/catalog/tests/perf/scroll-bench.mjs --port <main-port> --json /tmp/main.json --label main
node apps/catalog/tests/perf/scroll-bench.mjs --port <port> --json /tmp/<branch>.json --label <branch>
node apps/catalog/tests/perf/scroll-bench.mjs --compare /tmp/main.json /tmp/<branch>.json
```

The standard run takes about 9 minutes and uses one headless page at a time. Options:

| Option | What it does |
| --- | --- |
| `--port <n>` | The dev server to measure (default 5611). |
| `--runs <n>` | Measured runs per scenario; medians are reported (default 3). One warm-up pass over every page runs first and is thrown away. |
| `--throttle <n>` | CDP CPU throttling (default 4; 1 is off). |
| `--json <file>` | Every run and the medians. |
| `--only <regex>` | Only the scenarios whose name matches, e.g. `collection/table`, `:fling$`, `load/`. |
| `--full` | Every page with every input (the standard set skips some `#/perf` ones). |
| `--skip-load` | No first-load scenarios. |
| `--trace <regex>` | One extra traced run of the matching scenarios, outside the medians: a CPU profile (self time per function, with callers), forced layouts and style recalcs by caller, style invalidation reasons. |
| `--trace-dir <dir>` | Keep each traced run's trace (open it in DevTools' Performance panel) and four of its presented frames as JPEGs, named with the committed scroll position and counter. |
| `--compare a.json b.json` | The change from a to b per scenario and metric, and over all scenarios. |

Every run uses a fresh browser context at 1280×800, so localStorage is empty and the Collection has
its five starter views. The one thing seeded is Favorites: every third artwork, so the Favorites
view isn't empty.

## Scenarios

- Pages: the Collection views (`collection/table` All artworks, `collection/gallery` Gallery,
  `collection/list-grouped` By century, `collection/board` Largest by department,
  `collection/favorites`),
  `#/perf?rows=1000` as table, list, gallery and board (`perf1k/*`), and `rows=10000` as table and list
  (`perf10k/*`). A board scrolls its tallest column.
- Inputs, all from the top of a freshly loaded page, with the pointer over the list:
  - `slow`, `fast`, `fling`: `Input.synthesizeScrollGesture` with a mouse wheel at 1,000, 8,000 and
    40,000 px/s (2 s, 2 s and 1.5 s, or to the end of the list). This goes through Chrome's input
    pipeline, so the compositor scrolls on its own thread ahead of the page, as with a trackpad.
  - `thumb`: the scrollbar's thumb pressed and dragged from top to bottom in 1.5 s. The moves go out
    on time without waiting for the page, as a real pointer does.
- Standard set: every Collection view with every input, `perf1k/*:fling`, `perf10k/*:fling|thumb`.
- First load: `load/collection` and `load/perf1k-table`.

## What the numbers mean

Main thread (from a task queued after each frame's rendering and `Performance.getMetrics`):

| Column | Meaning |
| --- | --- |
| `fr50`, `fr95`, `drop%` | Time between the page's animation frames while the list moves, and the share of vsyncs it missed. Under 4x throttling with a heavy page these are few frames, so read them with `stal%`. |
| `script`, `style`, `layout`, `lay#` | Main-thread ms (and the layout count) during the gesture. The bench's own sampling is subtracted from script (`benchSelfMs` in the JSON). |
| `longtk` | Long tasks' total ms. |
| `nodes` | Elements the page added to the DOM during the gesture. |

What reached the screen (from a light trace of every run: Chrome's `ScrollJankV4` and
`PipelineReporter` events). The compositor shows the rows the main thread last committed at its own,
newer scroll position; the running sum of each presented frame's scroll delta is where the screen
was (for `thumb`, where the pointer put the thumb), and the sampler says what had been committed by
then:

| Column | Meaning |
| --- | --- |
| `scrBl%`, `scrBlPx` | Share of presented frames with a gap in the list (a stretch no row covers, wider than the widest gap the view has at rest), and the tallest gap in px. This is the blank space you see while scrolling fast. Checked by eye against trace screenshots (`--trace-dir`). |
| `dom%` | The same check on the committed DOM at its own scroll position. It is near 0 almost everywhere: a check at rAF or commit time misses what the compositor shows, which is why `scrBl%` exists. |
| `lagRow` | How far (p95, in rows) the committed content, the counter included, trails what's on the screen. |
| `stal%` | Of the frames presented while scrolling, the share where the main thread's update didn't make it (`PRESENTED_PARTIAL`): the screen moved but the counter, newly drawn rows and anything else the page draws didn't. |

Scrollbar and counter:

| Column | Meaning |
| --- | --- |
| `sh#`, `shVar` | How many times the scroller's `scrollHeight` changed while scrolling, and by how many px in all. Each change resizes and moves the thumb, under the pointer when dragging it. |
| `back` | Frames where the thumb moved up while scrolling down (`thumbBackPx` in the JSON is how far). |
| `cErr` | The counter ("85 of 1,000", the popout beside the thumb) minus the row actually at the top of the list, median in rows, on committed frames. In the table it is 2 at rest: it counts the row hidden under the sticky header. Only the `#/perf` pages have it: the Collection's ids don't say where a row sits. |
| `px/s` | The scroll speed reached. |

The JSON has more per run: `counter.{updates, truthChanges, stalePct, errP95, popOffP95}`,
`thumbUnevenPct`, `compDropped`, `checkerboard` (frames Chrome flagged as missing content),
`scrollJanky` (Chrome's own scroll jank count), `screenLagP50/P95` in px, `gestureMs`.

First load: `firstRow` (navigation to the first frame painted after a row exists), `idle` (until no
DOM changes, long tasks or requests for a second), requests, `jsKB` (encoded script bytes; a dev
server's, so much bigger than a build's), DOM nodes, main-thread script ms, layouts, long tasks.

## Noise

Several runs may share one machine, so prefer counts (`lay#`, `nodes`, `sh#`) and the screen shares
over ms. Measure `main` and the branch back to back on the same machine; `--compare` of two runs of
the same code shows the noise.
