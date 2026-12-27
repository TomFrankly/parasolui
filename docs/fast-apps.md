# Fast apps at any size: the recipe

How to build a Parasol UI app that stays fast whether a database holds 100 rows or 400,000: what to
keep in the browser, what to ask a database for, and what to cache. Each pattern names the
measurement behind it. They come from a benchmark app (not part of this repo), where all 16
databases of a public game dataset (Species, Moves, Items, Learnsets and the rest; Learnsets:
387,803 rows, 64 MB of JSON) run either in the browser (`?store=memory`, the default)
or from one SQLite file (`?store=sqlite`). Times are Chrome under 4x CPU throttling unless they say
"server", which is Node 24's `node:sqlite` on an M4 MacBook Pro, unthrottled.

The app around the data (a ViewHost per page, saved views, links between collections, a big
collection loaded when its page opens) is in the views package's
[quick start](../packages/views/README.md#quick-start).

The pieces:

- `@parasolui/views/sql`: the view's query as parameterized SQL (filters with nested groups and
  relations, search, multi-key sort, groups with counts, summaries, windows, labels), plus the
  table layout and writes. Plain TypeScript; it runs anywhere a `SqlConn` (`all`, `get`, `run`,
  `exec`) does.
- `@parasolui/views/core`: the request and answer (`QueryRequest`, `QueryAnswer`,
  `RecordRequest`, `WriteRequest`, `BodyWrite`), and `answerFromSource`, the same answers from a
  MemorySource (the reference the SQL is tested against).
- `QuerySource` (`@parasolui/views`, `packages/views/src/sources/query.svelte.ts`): a DataSource that asks for windows as
  the view scrolls, with the caching below.
- The benchmark's `server/api.ts` (one HTTP endpoint per verb, mounted in Vite and in <!-- ref-ok: the benchmark app's code, not in this repo -->
  `scripts/serve.mjs`) and `scripts/build-sqlite.mjs`.

## 1. Keep small databases whole, query big ones

Rule: fetch a database of up to about 5,000 rows whole into a MemorySource. Past that, when every
row should still be in the browser (up to a few hundred thousand), fill a MemorySource in parts
with `loadRows`; when there are more, or the rows live on a server, make it a QuerySource. The
table below ("Whole, in parts, or by query") sets the three side by side.

- A MemorySource does everything (board, gallery, calendar, graph, group, calculations, select
  all) and its queries cost nothing once loaded. At the benchmark's sizes (Items: 2,223 rows; Machines:
  2,508) loading whole over the API is one request each.
- A QuerySource holds only what's near the screen, so its memory and its first frame don't depend
  on the table's size. It can't yet do what the kit needs every row for (see "Limits").
- `?local=<n>` moves the line, so it can be measured per app.

### Whole, in parts, or by query

Three ways to get rows into a view, by how many there are and where they live:

| | Whole (MemorySource) | In parts (MemorySource + `loadRows`) | By query (QuerySource, PagedSource) |
| --- | --- | --- | --- |
| Use for | Up to a few thousand rows | Every row in the browser, too many to parse in one go (10,000 to a few hundred thousand) | More rows than the browser should hold, or rows that live on a server |
| First rows | Once the whole file is parsed | Once the first part is in | Once the first window comes back |
| While loading | A skeleton | The rows in so far; a gray stand-in for each still to come, so the count and the scrollbar are the whole load's; a line at the foot, "40,000 of 100,000 rows loaded" | Stand-ins for rows not fetched yet |
| What works | Everything | Everything, on the rows in so far: a sort, filter, search, group or calculation covers them, and says so until the last part | What the server answers; no board, gallery or calendar over every row (see "Limits") |
| Memory | Every row | Every row | What's near the screen |

In parts, `loadRows(source, files, { total })` from `@parasolui/views/load-rows` fetches each file,
checks its SHA-256 when one is given, parses it in a worker, and puts its rows in a part at a time,
each sized to take a few milliseconds, so no task on the page runs long. Files are newline-delimited
JSON (read as they download), a JSON array, `{ rows }` or `{ columns, count }`.

A view's host now fills a flex parent (`flex: 1`), as it already filled a block one: in a flex row
it takes the row's width beside any fixed-width siblings, where it used to shrink to its content,
and in a flex column with a header and footer it takes the height left between them. A layout that
relied on the host shrinking in a flex row should give it a width (`flex: none` or a `width`).

Any source can be filled in parts, not only a MemorySource: set `loading` while rows are on their
way, `total` to the rows to expect when known, and `error` to a sentence if they stop coming; add
each part after the rows in, with a new `rows` array (and `column` arrays) made by
`grown(before, after)` from `@parasolui/views/core`, so each part costs its own rows (the contract
is in `packages/views/src/core/model.ts`, DataSource `loading`). A stand-in is the same idea as a positional source's
row not yet fetched: a place in the view's order that a row will fill, drawn and counted the same
way. While filling, a view adds stand-ins only for a flat table or list with no filter or search;
under a filter or search, a group or Load more, it can't say where rows to come would go, so it
shows the rows in so far and the line at the foot.

What a part costs: its own rows, in every layout over a MemorySource, sorted, filtered, searched
or grouped. A view's groups are kept from one part to the next: each group takes the part's rows
that land in it (a row with several values, a multi-choice or a relation, in each of its groups),
only the groups that took rows become new arrays, and where each row sits in each group grows with
them (`core/group-places`), so a row's place, the rows once each and a group's summary cost the
part, not every row. A grouped table, list or board draws by place from the groups, so a part
redraws only what's on screen: a list draws every group's heading and space as it always has (so
its height and every row's place are the same however the rows came) but only the rows near the
screen, and only the headings near the screen roll their counts as rows come; a board draws only
the columns near the screen across, the rest as empty columns as wide, and in a board with
subgroups each column draws only the cards near the board's scroll. A row's page open beside the
view or full stays as it is. A layout over few
enough rows to draw them all (a search's first matches, a short column) draws only those near the
screen while the rows come, then the rest a few a frame.

Not kept from part to part: a grouped view that is also sorted works its groups out again each
part (a new row can land anywhere in a group's order), and so does one with subgroups or Load more.
There, and wherever a part costs the view more than a part should whatever its size, `loadRows`
takes larger parts rather than smaller. It sizes each part from what the last few cost: what a
part costs whatever its size (where their costs against their rows meet no rows) and what each
row adds. A part aims at that fixed cost plus 12 ms, up to 36 ms in all (under a long task, with
room for a busy machine), and grows at most twice the last. Once the fixed cost leaves less than
12 ms for rows under 36 ms (past 24 ms), each part is twice the last until its rows cost 12 ms past
the fixed cost, so a part then costs up to the fixed cost plus 12 ms (48 ms at a fixed 36 ms), and
the groups are worked out again a handful more times, not once per hundred rows. A test sweeps the
fixed cost from none to 60 ms: the parts never grow in number as it goes up (9 to 12 for 60,000
rows), where before a fixed 34 ms took 50 parts and 2.8 s against 12 parts and 0.76 s at 38 ms. The first part, which pays for the view's first drawing too, doesn't set the size;
the next is as big. A part that cost far more than the ones before (a spike) doesn't shrink the
next. Before, those parts shrank to 100 rows each, every one paying for the whole view, and
100,000 rows grouped by a multi-choice took 50 to 65 s. Gallery, calendar and graph aren't drawn by place and aren't measured
in parts here.

A part's cost is its own task: from putting it in to the next task, or to the next frame where the
page draws first, not after that frame. On a slow machine (CI's runners, or 4x to 8x CPU here) a
frame lands between most parts and the next timer; counted in, it made every other part look many
times dearer, the spike rule halved the next, and the parts fell to the fewest rows: 129 to 358
parts of a load that takes 48 to 60, each drawn again, 2.6 to 4.4 times the time of the same load
at once on CI. A unit test draws a frame after every other part and fails on the old count.

While rows come, a table's drawn rows are a layer of their own (`will-change: opacity`). Sorted
and scrolled down, rows going in above the screen move every row on it, and without the layer each
part painted the whole screen again: at 8x CPU, render tasks of 60 to 80 ms (paint 25, layout and
pre-paint 13 each), 61 long tasks in a load against 7 with the layer. The layer is made by opacity,
not a transform: a transform would make it the frame a row's fixed elements (an open picker, a
cell's format bar) are placed in, and they'd move when it goes after the last part.

While rows come, a table, list or board column also draws 200 px past the screen instead of 600
(`windowWhileFilling`, RowWindow's `overscanNow`). Each part draws the rows drawn again, those past
the screen as much as those on it: scrolled down a sorted table at 11x CPU, the frames after parts
were 55 to 130 ms, mostly paint, with 600 px; with 200 px, 50 to 75 ms, and the load took half the
time. Once the last part is in, the layout draws the rest a step a frame. A frame there costs
something before it draws a row (the layout's style, layout and paint), so the steps are sized from
a frame timed with no step and what each px adds past it (over all the steps so far, as a step can
cross no card's edge and the next several), to cost about 30 ms in all, or 12 ms past the frame
where a frame alone costs that much. A fixed number of items a frame made frames of 100 ms and more
on a slow CPU, and a fixed least step of 40 px was 80 to 127 ms of new cards a frame on a board
grouped by a date at 11x CPU. A table's rows drawn light while rows came are drawn full only once the rest are
out: both in one frame was 50 to 70 ms at 11x CPU.

The load spec holds the tasks for a second past the last part too (`AFTER_MS`), as that is the
load's work as well. It found two more:

- A stylesheet with cascade layers (`@layer`) that arrives once the page has drawn makes Chromium
  restyle every element on the page. The dialogs' stylesheet came with their code, fetched while
  idle after the load: 72 to 92 ms of style recalculation at 4x on a scrolled table. ViewHost now
  imports the dialog and drawer stylesheets itself, so they're in the page's first stylesheet. A
  stylesheet fetched later must not declare layers.
- ProseMirror's model reads an `Error`'s stack as it starts, to tell V8, and the browser then parses
  the whole file it's in again for the stack's positions. In the editor's chunk (a million characters
  unminified) that was 113 to 127 ms at 11x CPU; `pageEditor` now loads the model first, in a chunk of
  its own, and the editor after: 11 ms and 27 ms.

What the user does while rows come:

- Select all selects the rows in so far, and the count says as many; rows that come after aren't
  selected (as when anything else adds rows), so Delete and Copy act on what the count says.
- Edits are undo steps as usual: a part that only adds rows keeps the undo history, and an undo
  leaves the rows that came since. A part that changes rows already in clears it, as `put` does.
- A screen reader reads the rows in so far (the view is busy only until the first part) and hears
  "100,000 rows loaded" when the last is in.
- If a file fails or the load is stopped (`signal`), the rows in so far stay and the view says why
  at its foot (the source's `error`).

`loadRows` details: it counts the rows already in the source in `total`; two loads into one
source at once add up, and `loading` ends with the last. A hidden tab draws no frames, so the rows
go in without waiting for one. The worker needs `worker-src 'self'` under a Content-Security-Policy;
if it can't start, the rows are read on the page, a batch at a time.

The load spec holds every way of grouping (none, a choice, a multi-choice, a date, a number, a
relation) in a table, a list and a board, each with and without a row's page open beside the view,
to the same terms while the rest of 100,000 rows come (40 pieces 60 ms apart, 4x CPU): no task past
100 ms, a hitch anyone sees and well past what a part is sized to cost; at most 50 ms of total
blocking time (the time each task runs past 50 ms, added up), one stray task's worth, which other
work on a busy machine can cause where parts running long would each add to it. A view answers a
part as it answers any edit, over every row, so a part can't cost much less than one edit to the
same view: the spec times one (the first row moved to the group or place of the first row with
another value, the median of three, its task or its frame) once the rows are in, and where that
plus 12 ms passes 50 ms, a task is long past that instead (never past 100 ms, a freeze anyone
feels) and a hitch past that and 12 ms (never past 112 ms). An edit that moves nothing costs 2 to
3 ms whatever the view, so the edit has to move a row. On this laptop at 4x most views' edit is 1
to 40 ms, so the terms are as stated; a multi-choice, relation or number grouping's is 45 to 80 ms
(a board sub-grouped by a choice 155 ms, #343), and on CI's runners, two to three times slower,
more views pass it. The worker hands rows to the page 500 at a time: copying 2,000 in one message
took up to 50 ms on a slow machine. The rest come in no
more than twice the time the same layout takes ungrouped, a run that misses getting a second run
and the better of the two counting. In the last run (load average 9.5 to 10), every one was within
1.3x of ungrouped (2.4 to 3.2 s); two had one task of 55 to 59 ms (a table by a number or a
relation with a row's page open). Before, a multi-choice grouping took 50 to 65 s, a board by a
number (130 columns) 19 s with tasks up to 10 s, and a list by a number had a task of 60 to 120 ms
every part.

The views whose parts each go over every row again (sorted and grouped, a load limit, sub-groups)
are held instead to the same load put in at once, unpaced, the better of two runs each way: no
more than twice its time, and the same task terms once the first rows show. In the last run (load
average 6 to 8), in parts against at once: a table grouped and sorted 1.5x to 1.8x, grouped by a
multi-choice and sorted 1.8x to 2.1x, with Load more 1.4x, a list with Load more 1.1x, a board with
sub-groups 1.0x to 1.1x, a table grouped and sub-grouped 1.5x, ungrouped 1.3x to 1.4x. A
multi-choice grouping that's also sorted pays for every row's groups again each part (about 25 ms
at 4x), and parts that double add up to about twice the last, so it sits at the ceiling: 1.8x to
2.1x with the loader before and after the change above, at the same load Taking in only each part's new rows (grouping
and sorting them into what's there) would end that; it's a larger change, #345.

A board with sub-groups scrolls as one, so each column's cards are windowed by the board's scroll;
the spec steps it top to bottom 40 times while the rows come and again once they're in, and every
step has cards on the screen (36 to 56). With each column windowed by a scroller of its own that
never moved, every step past the first showed none. A grouped list is stepped from the top, to each
heading and to the bottom twice: no row moves by more or less than the scroll, and the second pass
gives the same height at each step as the first (it settles 2 px a group as each heading is first
drawn, the same on main).

Measured (tests/load-rows.spec.ts, production build, 4x CPU, 100,000 rows of 13 fields, 14 runs
on a laptop busy with other work, load average 18 to over 200, so the times vary from run to run):
with a slow network the first rows show in 1.2 to 1.6 s sorted or searched and 3 to 11 s unsorted
(the first rows wait for the first part, which is bigger), and the last part is in 0.7 to 2.9 s later.
Scrolled down and sorted by Seen, the test lets the rest of the file in itself, all at once (a part
every frame) or in pieces 150 ms apart, and the first row seen below the header stays where it is
either way. From the first rows until the last part, no task passed 50 ms unsorted or sorted by
Name in any run, nor searched once the first batch of full rows was cut to one row. The few that
did (52 to 69 ms sorted by Seen; 53 to 165 ms with the rest arriving in pieces) came at load
averages of 31 to 96. The tasks before the first rows (the app starting and its first drawing, 300
to 450 ms, then 55 to 220 ms) are counted apart, as on any first load.

## 2. One SQLite file, laid out for the views

The benchmark's `scripts/build-sqlite.mjs` makes it in about 20 s: 486.6 MB with 79 indexes and 4,869 page bodies <!-- ref-ok: the benchmark app's code -->
(51.9 MB).

- **Typed columns** (`c_<field>`) as the values are, so a window reads them straight out.
- **A rank column per sortable field** (`k_<field>`): the type's own order (the kit's collator,
  numbers inside text, choices in option order, relations by name) worked out once at build and on
  write. SQL then sorts by a number, through an index. `node:sqlite` has no way to register a
  collation, so this is also the only way to sort exactly as the in-memory views do.
- **Indexes on `((k IS NULL), k)` and `((k IS NULL), -k)`**: empty values last in both directions,
  as the kit sorts them, and every sort is an ascending index scan. Server: the first 60 rows of
  any sort on Learnsets in 1.6–1.9 ms.
- **Link tables per list relation** (`l_<table>_<field>(src, val, ord)`), indexed both ways:
  `(src, ord)` reads a row's list in order, `(val, src)` finds the rows pointing at a record.
- **Names in one table** (`names(ref, kind, name, lname)`), keyed by global id (`move:33`): a
  relation's label, sort rank and filter all read it. Indexed by kind only (an index on
  `(kind, lname)` cost 28 MB for no query that used it).
- **Page bodies in their own table**, so a window never reads them.
- **FTS5 with the trigram tokenizer** over each row's search text, `detail=none`. It serves
  `LIKE '%text%'` for three letters or more, but only without an `ESCAPE` clause: with one it read
  every row (64 ms on Learnsets), without it 8.8 ms. Text holding `%` or `_`, and shorter text, go
  through `instr` instead (28.9 ms for two letters on Learnsets).
- **Indexes chosen from saved views**: each saved view's sorts, groups and filters, plus every
  sortable field both ways on tables of 10,000 rows or more. In dev, the benchmark's `server/api.ts` logs the plan <!-- ref-ok: the benchmark app's code -->
  of any query over 50 ms that scans a table or sorts without an index (`explainQuery`,
  `planWants`).
- **Counts, group counts and summaries by query**: Learnsets' group by choice in 13.6 ms, by
  relation (834 groups) in 15.4 ms, server.
- **Pragmas**: built with `journal_mode=OFF`, `synchronous=OFF` and an exclusive lock (the file is
  thrown away if the build fails), then switched to WAL. Served with WAL, `synchronous=NORMAL`, a
  1 GB `mmap_size` and a 64 MB page cache.

## 3. Work out what the index needs before you ask

A relation filter (`is <name>`) first ran as `c = ? OR name_of(c) = ?`, which no index can serve:
91.7 ms on Learnsets. Working out the ids first (`c IN (SELECT ? UNION SELECT ref FROM names WHERE
kind IN (…) AND lname = ?)`) lets the column's index (or the link table's `(val, src)` index) find
the rows: 0.7 ms.

## 4. One request per view state

A view state (its sorts, filter, search) asks once: the count, the windows on screen and one past
them, and the names of every record those rows point at come back together. Scrolling asks only
for the windows it lacks, neighbors merged into one request, with `count: false`.

- **Cancel what's been overtaken.** A new view state aborts the requests of the one before
  (`AbortController`). The server also skips a request whose caller has gone, and a request a newer
  one on the same lane has overtaken (`x-lane`, `x-seq`: one lane per page and table), before it
  runs: SQLite here is synchronous, so a dropped request costs nothing.
- **Prepared statements, kept.** One per SQL text (the benchmark's `server/conn.ts`): a view's queries repeat <!-- ref-ok: the benchmark app's code -->
  with new values. A session of every Learnsets operation used 16 statements.
- **Report the database's time apart from the trip.** `Server-Timing: db;dur=…, app;dur=…` and
  `ms` in the answer; QuerySource's `onTiming` hands both to the app.

## 5. Offset paging is fine with an index

Keyset paging (`WHERE (k, rowid) > (?, ?)`) is built (`QueryWindow.after`, `QueryAnswer.next`), but
measured against offset on Learnsets sorted by level (server, 60 rows, count off):

| Depth | Offset | Keyset |
| --- | --- | --- |
| 0 | 0.1 ms | – |
| 10,000 | 0.2 ms | 0.5 ms |
| 100,000 | 1.0 ms | 3.1 ms |
| 380,000 | 3.2 ms | 3.4 ms |

With the sort's index covering the query, skipping rows is a walk along the index, and offset lets
the scrollbar's thumb jump anywhere. QuerySource uses offset; keyset is there for APIs that only
page by cursor.

## 6. Caching

Each one is an option of QuerySource, switchable from the benchmark's address (`?cache=0`,
`?prefetch=0|3`, `?keep=1`), measured on Learnsets at 4x CPU. They all live in the kit: none
knows anything about the benchmark app.

| Option | What it bought | What it cost | Verdict |
| --- | --- | --- | --- |
| **Window cache by view state** (8 states, fresh for 30 s, then shown and asked again: stale-while-revalidate) | Going back to a sort: real rows in the first frame, 954–1,163 ms, no request. Without it: 1,484–1,562 ms and a request | Memory for up to 8 × 40 windows of values (a bound: `valuesHeld` stays under it however far you scroll, tested) | On (kit) |
| **Prefetch one window in the scroll direction** | Blank rows ahead on a fast scroll: 21.9% with it, 40% without; 3 windows: 18.8% | One more window per request; no change in main-thread time beyond noise | One window (kit) |
| **Keep the rows before until the answer** | Nothing on screen goes gray | The first frame after a sort came later: 754–983 ms against 424–607 ms with stand-ins, real rows at the same time either way | Off by default (kit option) |
| **Row cache by id** | A row opened from a link, and its page, without a window; one place a value changes for every view | A Map trimmed to what's held | On (kit) |
| **Optimistic writes with rollback** | A typed value shows at once; a refused one goes back with an error | Without sync, a pending write can be overwritten by a later answer (see Sync, point 7) | On (kit); under sync the pending queue is the app's engine, read through the `overlay` option |
| **Names of big databases by id, batched** | Learnsets' 387,803 names never load: those a view needs come with its answer, others 500 at a time in one request | A ref shows its id until its name comes | App (the benchmark's resolver) |

The biggest finding is what didn't help: once SQLite answers in 2–30 ms, every one of these is
small next to the browser's own work per change on a long table (see Limits).

## 7. Writes

- **A cell** shows its new value at once, goes to `/api/write` (in the benchmark app now a `setCells`
  mutation, logged and pushed: see Sync) in a transaction that keeps the rank, lowercase, day,
  link, search and FTS columns in step, and is put back if the server says no. Undo and redo write the values before and after. Other remembered view states are dropped:
  their order and counts may have changed.
- **A row's page** loads when the row opens (`bodyLoaded` says when; ItemPage waits, since the
  editor reads its document once) and saves 600 ms after the last change. The longest page
  (Wailord's, 212,459 words, 1.57 MB of JSON) parses in 6.3 ms and serializes in 2.8 ms (server),
  and writes in 2.3 ms; in the browser the save is one `JSON.stringify` a pause, not one a key.
- Renaming a record rewrites the name, search text and search index of every row pointing at it,
  in the same transaction (the benchmark's sync authority; 0.56 s for a Species row, which hundreds of
  Learnsets rows point at). Their sort ranks by that relation still go stale until the next build.

## Sync (built in the benchmark app: server and client)

What a query-backed app does when more than one person or tab changes the same data. The server
half is built and tested in the benchmark app (`server/sync/`, on Node, and the same code
on a SQLite Durable Object in `worker/`, run locally only so far; the README says
what a client must do). The browser client is `src/lib/sync/`, with small hooks in
the kit's QuerySource. No sync engine surveyed (2026-12-06) runs on
Workers with SQLite and answers queries on the server, so this is hand-built on the pattern Linear,
Figma and Replicache describe. `core/sql` and `QuerySource` already keep to it: `core/sql` reads
and writes only through `SqlConn` (four functions, which a Durable Object's `ctx.storage.sql` can
implement) and uses nothing from Node; `QuerySource` talks only through `QueryTransport`.

1. **Authority: one SQLite-backed Durable Object per workspace.** It holds the rows, the change
   log and the WebSocket hub, so a write and its log entry commit in one transaction. A small D1
   database holds only what spans workspaces (users, memberships, the workspace list). Files go to
   R2.
2. **A change log.** Each workspace has a `changes` table: `seq` (increasing, never reused), table,
   row id, op, the client id it came from and its mutation id. Every row keeps a `version`.
3. **Named, idempotent mutations.** The client sends `{clientId, mutationId, name, args}`. The
   server remembers each client's last mutation id and skips a repeat; the answer carries the `seq`
   it committed at.
4. **Push after commit.** `{seq, changes}` goes out over hibernating WebSockets: the whole change
   for small rows, a hint ("row X's page changed") for big values such as page bodies.
5. **Catch-up.** `changes since N` returns the latest change per row, or `reset` when N is older
   than the log keeps; on `reset` the client asks its open queries again.
6. **Views stay server queries** (this recipe's `core/sql`: filters, windows, counts). The client
   keeps windows by query key. A change to a row it holds patches that row in place; a change that
   could alter a query's membership, order or counts marks the query stale and asks again. This is
   Figma's lesson from LiveGraph: invalidate and refetch, don't apply changes to queries.
7. **Optimistic writes rebase.** The screen shows the server's state with the pending mutations
   replayed on top. A mutation is dropped once the client's cursor passes its `seq`. Pending
   mutations live in a queue of their own, never written into cached rows.
8. **Conflicts.** Per-field last writer wins, in server order, for a row's properties. `version`
   plus a 409 for edits that must not merge.
9. **Offline.** Keep the queue in IndexedDB and replay it; idempotent mutations make that safe
   (built: see the client below).
10. **Page bodies.** `prosemirror-collab` with a Durable Object per document is the simpler choice;
    Yjs if offline edits must merge. The editor's `appendTransaction` normalizers must first be
    made safe to run on every collaborator.

**What's built (the benchmark app, `server/sync/`).**

- `protocol.ts` is the spec: mutations (`setCells`, `addRow`, `deleteRows`, `setBody`,
  `markCaught`) with validators, results (`{seq}` or `{error, code}`: 400, 404, 409 with the
  row's current state, 500), changes, catch-up pages, resets, deltas and the socket's messages.
  `PROTOCOL = 1`.
- `authority.ts`, a `Workspace` over any `SqlConn`: the change log (`changes`, one entry per
  changed row), each row's version (`row_versions`, the seq of its latest change; kept after a
  delete), each client's last mutation and its result (`clients`), an epoch, and schema
  migrations stamped in `sync_meta` (the sync tables', then the app's: the benchmark's adds the
  `caught` checkbox). A mutation is one transaction: checks, writes (names, links, search text
  and FTS kept in step, also for rows pointing at a renamed record), log, versions. A repeat
  returns the remembered result; a lower mutation id is refused. `changesSince` coalesces to one
  change per row and pages by version (500 rows a page, `after` to go on); below the pruned
  floor, past the head or in another epoch it says `reset`. Pruning keeps 100,000 changes and 30
  days, 10,000 at a time. Every statement binds at most 100 parameters (tested).
- Node host: `POST /api/mutate`, `GET /api/changes?cursor=`, and a WebSocket at `/api/live`
  (hello with a cursor → the missed changes, then live deltas; a socket more than 4 MB behind or
  silent for a ping is dropped). The WebSocket server is 200 lines in `ws.ts`, no dependency.
  `/api/write` and `/api/body` are now thin wrappers over `setCells` and `setBody`.
- Deltas are `{from, seq, changes}`: a client applies one when `from` is its cursor, ignores it
  when `seq` is at or below it, and catches up over HTTP on a gap. Page bodies never travel in a
  change: a change to one is a hint to fetch it, so no message comes near a Durable Object's 1 MiB
  socket limit.
- Tests: property tests (fast-check) against a model, over random histories with pruning, paging,
  repeats, concurrent clients and injected failures: the replica built from catch-up and deltas
  always equals the server, and the derived columns always match a rebuild (`verify.ts`).

**Measured** (`node scripts/sync-bench.mjs`, the real 476 MB database, M4 laptop,
2026-12-07):

| What | Time |
|---|---|
| Open, first time (migrations: sync tables, the `caught` column, Species search text) | 1.1 s |
| Open, after | 2.8 ms |
| A Learnsets cell (`level`, 387,803 rows) | median 0.65 ms, p95 7 ms |
| A Species cell (`height`) | median 1.7 ms, p95 5.4 ms |
| Mark one Species row caught · 100 at once | 1.4 ms · 97 ms |
| A typical page save (10.4 KB) | median 0.12 ms |
| Wailord's page save (1.58 MB, 212k words) | median 14 ms |
| Rename a Species row (rewrites every row pointing at it) | median 0.56 s |
| Add a Learnsets row · delete one | 170 ms · 0.16 ms |
| 1,000 Learnsets rows in one mutation | 127 ms |
| `changesSince`, 1 behind | 0.8 ms, 0.1 KB |
| `changesSince`, 1,000 behind | 17 ms over 2 pages, 84 KB |
| `changesSince`, 100,000 behind (88,308 distinct rows) | 6.7 ms a page, 0.58 s for all 177, 7.1 MB |
| Prune 10,000 log entries | 28 ms |

A delta for one cell is 138 bytes on the wire (frame included); a page save's hint is 122. Adding
a Learnsets row is slow because `core/sql`'s `rankFor` reads every distinct rank of each sorted
column to place the new value; a cell edit pays the same for its one column, cheap on `level`.

**On a Durable Object** (the benchmark's `worker/`, run locally in `wrangler dev` and workerd's
test pool; `worker/DEPLOY.md` has the deploy, the costs and the limits). The `Workspace` runs <!-- ref-ok: the benchmark app's code -->
unchanged over a 90-line `SqlConn` on `ctx.storage.sql`, with `transactionSync` as its
transaction. What the port taught:

- **Check the platform by test, not by docs.** One probe file (`test/platform.workers.ts`) settled <!-- ref-ok: the benchmark app's code -->
  every question in an afternoon. AUTOINCREMENT, ANALYZE and FTS5 trigram work. BEGIN, SAVEPOINT
  and the tuning PRAGMAs are refused. The 100-parameter limit is exact.
- **One surprise forced a change:** a LIKE pattern over 50 bytes is refused, even when the FTS
  index serves it. Long searches now narrow by their first 48 bytes through the index and check
  the whole text with `instr` (`fitLike`). A test on Node holds the same 50 bytes, so it can't
  come back unnoticed.
- **Write once, test twice.** The SqlConn conformance cases and the oracle's property tests
  (model, generators, properties) take an injected `expect` and a fresh-database factory. The
  same 120 runs pass on node:sqlite and on the object's SQLite, in about a second each.
- **Hibernation is mostly about where state lives.** Each socket's attachment holds its client id,
  cursor, epoch, protocol and user. A woken object (a new instance, nothing in memory) rebuilds the
  Workspace and broadcasts from the attachments. A socket whose cursor is behind gets catch-up pages
  instead of a delta it can't apply. Pings never wake it (`setWebSocketAutoResponse`).
- **Importing 476 MB:** resumable chunks (5,000 rows or 2 MB, each one transaction, ≤ 100
  parameters a statement), progress in a table, indexes and FTS built after the load in bounded
  steps. 2,078,727 rows in 25.5 s locally, 0.51 GB in the object, 13.3 million rows written
  (inside Workers Paid's 50 million a month). Every table's count and checksum match the source,
  and sample queries match the Node server's answers byte for byte.
- **Files and access:** pictures in R2 with immutable `private` caching and ETags. The workspace
  list and members in D1, looked up once a minute. Cloudflare Access verified in the Worker on
  every request, the socket included, failing closed when it isn't set up.

Measured against the Node server on the same laptop, the same day, same bench (`bench.mjs --store
sqlite`, 4x CPU throttling, 3 runs, medians; frame / settled ms). The Worker serves the built app,
Node's dev server the unbundled one, so first load isn't like for like:

| Scenario | Node (vite dev, :5671) | Worker (wrangler dev, :5670) |
| --- | --- | --- |
| First load, first row | 2,140 | 1,857 |
| Switch to Learnsets | 120 / 925 | 90 / 607 |
| Learnsets: search, typed | 241 / 1,223 (key p95 299) | 181 / 1,262 (key p95 433) |
| Learnsets: sort text | 243 / 623 | 236 / 547 |
| Learnsets: sort number | 268 / 652 | 247 / 561 |
| Open a typical page | 108 / 707 | 91 / 581 |
| Open Wailord's page | 102 / 1,241 | 74 / 1,255 |

In the object a Learnsets search answers in about 11 ms (Server-Timing: 3 statements, 58,901 rows
read), the same as Node. Deployed, each request adds the network's round trip.

**What's built (client, `src/lib/sync/`).** On by default with `?store=sqlite`;
`?sync=0` keeps the old request-per-write path for the bench.

- **The engine** (`engine.ts`, no Svelte, tested with a simulated server and clock in
  `testing/sim.ts`). One socket at `/api/live`: hello with the cursor, then catch-up pages or a <!-- ref-ok: the benchmark app's code -->
  reset, then deltas. It reconnects with exponential backoff and full jitter, pings after 25 s of
  quiet and drops a socket silent for 10 s more. It keeps **one mutation in flight**, because the
  server remembers only each client's last mutation id and result: a repeat after a lost answer is
  then always safe. A mutation leaves the queue once its result is in and the cursor has passed its
  `seq`. Page bodies go over HTTP (`setBody`), never the socket.
- **The overlay** (`overlay.ts`). Synced rows and pending mutations are kept apart; the screen is
  the synced row with the queue replayed on top (`replayRow`). A refused mutation (400, 404, 409)
  is taken back and holds every later mutation touching the same rows, so nothing builds on a value
  the server didn't take. The toast offers Retry (sends them again, with new mutation ids) and
  Discard.
- **Where changes land** (`tables.svelte.ts`). A `SyncRouter` sends each change to its table and
  buffers those that come before the table loads (up to 20,000, then a reset). Small tables, held
  whole (Species, Moves, Items, … ≤ 5,000 rows), are a `SyncedWholeSource`, a MemorySource whose
  writes all become mutations: undo and redo too, each a new mutation with the old values. Rows can
  be added and deleted in every whole table that isn't a join. The two big tables (Learnsets,
  Encounters) stay QuerySources, fed through `QueryTableSync`. A page changed elsewhere redraws an
  open page (its editor remounts) unless this tab has a save of its own pending: no merging inside
  a page.
- **The kit's hooks** (`packages/views/src/sources/query.svelte.ts`, the only kit change). An
  `overlay` option that `cell()` reads over the row cache, so a push can't overwrite a pending
  write. `applyChanges(OutsideChange[])` patches held rows and marks stale the remembered views a
  change could move (a filter, sort, group or search on a changed field; any add or delete). A
  change that arrives while a request is out is replayed over its answer, so the older answer
  can't win. `refreshBodies(rows)` refetches open pages after a hint, and `resync()` (after a
  reset) asks every open window and record again in place.
- **Offline and tabs** (`client.svelte.ts`). The queue, cursor and epoch are saved to IndexedDB
  (the app's own) on every change, so a reload or a closed tab loses nothing, and replays once.
  Each tab is its own client (an id per tab in sessionStorage, held with a Web Lock); a new tab
  takes over a closed tab's id when that one left changes queued. The browser's offline event stops
  the socket; a tab hidden for 5 minutes pauses until shown.
- **Status.** The kit's `SyncStatus` pill in the sidebar footer (nothing until the first sync, then
  "Saved", "Offline · 2 queued" or "Couldn't save · Retry"), fed by a `SyncTracker` over the engine,
  and per-cell pending and failed marks for both kinds of table. Species rows get "Mark caught" and
  "Release" in the row menu and the bulk bar, and a "Caught" view.
- **Limits.** One mutation in flight means a burst of single-cell edits goes one round trip at a
  time (a paste is one mutation). A delta lost in transit is noticed only by the next one's `from`,
  or 2 s after a result whose `seq` the cursor hasn't reached. Renaming a Species row takes about half
  a second on the server (every row pointing at it is rewritten), and its echo waits for it.

**Measured, two browsers** (the benchmark's `tests/sync.spec.ts`, real Chrome, M4 laptop, <!-- ref-ok: the benchmark app's code -->
2026-12-07; medians, p95 in brackets). Node is the Vite dev server on a copy of the 476 MB
database; the Worker is `wrangler dev` with the imported workspace and the built app.

| What | Node (:5680) | Worker (:5670) |
| --- | --- | --- |
| Keypress to paint, typing in a cell | 9 ms (17.7) | 10.9 ms (19.3) |
| Keypress to paint at 4x CPU | 14.3 ms (31.1) | 13.4 ms (21.1) |
| A write to its optimistic paint | 13.9 ms (one frame) | 6.6 ms (14.2) |
| One window to the other (local server) | 4.2 ms (10.7) | 7.7 ms (26.2) |
| Catch up 1,000 changes | 8 ms, 2 pages | 19 ms, 2 pages |
| Catch up 100,000 changes | 69–73 ms, 10 pages | 168 ms, 10 pages |
| The same with Learnsets on screen | 86 ms | 176 ms |
| Heap at rest with sync · without | 70.8 MB · 70.7 MB | 63.4 MB · 62.9 MB |

On the Worker, two windows left idle for 75 s kept their sockets (three pings, three pongs
answered while the object slept), and the first edit after reached the other window in 47 ms. A
client that fell 3 changes behind caught up from its cursor in 21 ms. With `wrangler dev` stopped,
a window queued its edits ("Offline · 2 queued"), and when it came back both windows reconnected,
sent the two once and stood at the head.

**How QuerySource's caching maps onto it.**

- Its window cache by query key (`cache`, `fresh`) is point 6's cache. `applyChanges` is its
  input from outside: a change patches the row cache by id when the row is held, and marks stale
  any remembered query the change could move. The view on screen asks again at once, the others
  when next shown (the stale-while-revalidate path that was already there).
- Its row cache by id is where deltas land. Windows read through it, so one patch shows in every
  view holding the row.
- Its optimistic writes follow point 7 when an `overlay` is given: the pending queue lives in the
  app's engine and `cell()` reads over the cached value, each entry dropped when the cursor passes
  its `seq`. Without one, a write goes into the row cache and a refusal puts the old value back, as
  before.

**What the kit already has.**

- `syncWrites` and `SyncTracker` (`packages/views/src/sources/sync.svelte.ts`, `@parasolui/ui/sync`): per-cell
  pending, failed and saved marks, Retry and Revert in a toast, saves held while offline.
  The benchmark app feeds them from its engine, for MemorySources and QuerySources alike.
- `PagedSource` and `QuerySource`: windows by query, stand-ins, a true count and scrollbar; with
  `overlay`, `applyChanges`, `refreshBodies` and `resync` for sync.
- `SourceChange` with `outside: true`: a change from elsewhere that views redraw for without
  making it an undo step. The hook a pushed change comes through.

**What the kit lacks for it.**

- The engine itself: the benchmark's `src/lib/sync/` (engine, overlay, IndexedDB storage, client id)
  is written against `server/sync/protocol.ts` and knows nothing of the benchmark app beyond its mutation <!-- ref-ok: the benchmark app's code -->
  names. Moving it and the envelope (client id, mutation id, result, change, delta) into
  `core/remote-query` is the step for a second app.
- A whole table under sync is a MemorySource subclass in the app (`SyncedWholeSource`) that turns
  every write into a mutation and keeps its own undo stack. A `mutations` option on MemorySource
  would make that a few lines.
- Keeping the screen still when rows are added above it (query-sources-plan §5, rule 103's
  `keepInPlace`).
- Merging inside a page: a page changed in another window replaces the open one (point 10).

**Open decisions.**

- A Durable Object per workspace (rows, log and hub together, one transaction) or a D1 database per
  workspace (one CMS's current design: easier to export and inspect, but the log and the hub then
  live apart from the rows, so a write can't commit with its log entry). The benchmark's port shows the
  Durable Object works. Its export is now an admin route that writes NDJSON into R2; restoring from
  one isn't built yet.
- Limits to design around: 10 GB per object; 8 MB per row (Wailord's page is 1.6 MB of JSON);
  100 bound parameters per statement (`core/sql` already passes lists as one JSON parameter
  through `json_each`, but a filter with many rules adds one per rule); LIKE patterns of 50 bytes;
  about 128 MB of memory per object; no export of its own (the benchmark's is an NDJSON routine into R2);
  migrations that run per object when it wakes.
- Whether a client library such as TanStack DB adds anything over the kit's own sources. It
  overlaps: collections keyed by id (the row cache), live queries (QuerySource's windows),
  optimistic mutations with rollback (QuerySource's writes). Its live queries run in the browser
  over the rows it holds, the opposite of point 6 for tables too big to hold.

## 8. Where it runs

The query layer touches the database only through `SqlConn` (four functions), and the views only
through `QueryTransport` (four async functions). So the same code runs in three places; only the
two adapters change.

- **Server** (built): `node:sqlite` beside the app, over HTTP. One file serves every user and
  every device; nothing to download first. A round trip on localhost added 1–3 ms to the database's
  time; over a network it adds the network's.
- **Desktop** (Electron or Tauri): the same `server/api.ts` in the main process, with <!-- ref-ok: the benchmark app's code -->
  `QueryTransport` posting over IPC instead of `fetch`. Same speed as the server, no network, and
  the file is the user's own. About 50 lines: an IPC handler that calls `answerQuery` and friends.
- **WASM in a worker** (not built): the official `@sqlite.org/sqlite-wasm` build, with the OPFS
  `SyncAccessHandle` VFS in a dedicated worker, implements `SqlConn` in about 40 lines; the worker
  answers `postMessage` requests with `answerQuery`, and `QueryTransport` posts to it. What it
  costs: the database has to be in the browser first. The benchmark's file is 486.6 MB (much of it
  indexes chosen for 400,000 rows), so a first visit would download it, or build it in the browser
  from 106 MB of JSON (the build takes 20 s in Node and would take longer in WASM); OPFS also
  needs a secure context and is per origin. Queries would cost about what they cost in Node (SQLite
  is the same C, a little slower as WASM), with no trip. It suits a local-first app whose data is
  the user's own and grows from empty (the Notion-style app), not a large shared dataset.

Recommendation: **the server** for the benchmark and for apps whose data is shared and already on
a server (a CMS's API can answer `QueryRequest` from its own database), **desktop** wherever the
app ships as one, and **WASM in a worker** only for the local-first app, with sync to a server for
sharing. All three keep the same `QuerySource` in the browser.

## First paint: the CSS of one theme

An app's first stylesheet carries Light and Dark only. Every other theme is its own file, fetched the
first time it is shown, and an inline script in `<head>` puts the saved theme on the page before
anything else loads, so a reload never flashes Light.

- **Stylesheet:** `@import 'tailwindcss'` and `@import '@parasolui/ui/styles/parasol.css'`. It
  brings `@parasolui/tokens/base.css` (Light's and Dark's tokens and hues) instead of every theme's.
- **Theme state:** `createTheme({ key })`. Nothing else to set: it sees base.css on the page (also
  when the kit's CSS arrives after the state is made) and loads `@parasolui/tokens/themes/<id>.css`
  (about 5 KB gzipped) when a theme is chosen, keeping the old theme on screen until the file is in.
  At start, the saved theme's Light or Dark mode goes on at once, so a dark theme never starts light.
- **A theme on part of the page:** `.<id>-mode` or `.ui-lab-<id>` on any element loads that theme's
  file as the class appears, whatever the page itself shows, so the element gets its theme's own
  tokens.
- **Where the files go:** each theme's file is inserted before the page's first stylesheet, where
  every theme's tokens were when parasol.css carried them all, so an app's own override of a theme's
  tokens (`:root.parasol-nordDark { --primary: … }`) still wins, after a reload or a switch.
- **Pickers:** a ThemePicker card loads its theme's file when it scrolls into view (about 5.7 KB
  gzipped each; the first open of the bench's picker fetches 7). Until then, or if the file fails,
  the card shows Light or Dark by the theme's mode.
- **No flash on reload:** `parasol({ theme: { key } })` in `vite.config.ts`, with the same `key`,
  `fallback` and `darkClass` as `createTheme`. At the top of `<head>` it writes a JSON map of each
  theme's file as the build named it (`#parasol-theme-sheets`), then `themeBootScript`
  (`@parasolui/ui/theme-boot`, about 2.8 KB): it reads the saved choice, sets the same classes on
  `<html>` as ThemeState, and adds the saved theme's file as a render-blocking `<link>` for at most
  a second. A slow or stalled file never holds the page: after a second it paints in the theme's
  Light or Dark fallback and takes the theme's colors when the file arrives. Storage holds only the
  theme's id; the address comes from the page's map and must be on the page's origin (or the
  build's, for a `base` on another host). `pageColors: true` also paints the page's background and
  text in the saved theme's colors until the CSS is in.
- **Content Security Policy:** the script is inline. Allow it by hash, `themeBootHash({ key })` from
  `@parasolui/ui/vite` in `script-src` (its text depends only on the options), or by nonce with Vite's
  `html.cspNonce`. The map is `type="application/json"`, which a policy doesn't block. The theme
  files are stylesheets on the page's origin (`style-src 'self'`).
- **A file that fails to load:** the page stays readable. base.css's rules cover every theme's
  classes, so the theme draws in Light or Dark (whichever it is closest to), `theme.failed` names
  it while it is shown, and the file is fetched again the next time the theme is wanted.
- **Every theme up front:** `@parasolui/ui/styles/parasol-all-themes.css` instead of parasol.css,
  for a page that shows themes side by side (the catalog). Nothing loads when a theme is chosen.

### Looks on part of a page

parasol.css has the rules for one look, on `<html>`. An app that also puts a look on part of a page
(`applyLook(look, element)`, or `data-parasol-look` on an element) imports
`@parasolui/ui/styles/parasol-nested-looks.css` in place of parasol.css, or
`parasol-all-themes-nested-looks.css` in place of `parasol-all-themes.css`. Without it that look
doesn't show, and a dev build says so in the console.

It's a file of its own because its rules use `@scope`, and WebKit works out an element's scope again
for each scoped rule it tries. An app with no looks inside the page has none of that.

### Changed: what an app that upgrades has to do

parasol.css used to carry every theme. Most apps need nothing: `createTheme`, ThemePicker and a theme
class on any element load the files they need. These still change:

- **An app with its own theme state** (not `createTheme`): call `watchThemeSheets()` once at start, so
  the theme it puts on `<html>` (`parasol-<id>`, `<id>-mode`) loads its file, and `await
  loadThemeSheet(id)` before switching, or the theme shows its Light or Dark fallback until the file
  is in. Without the boot script, a reload paints Light or Dark first.
- **A build without Vite** (esbuild, webpack, a plain `<script type="module">`): `@parasolui/ui/theme`
  imports fine, but the kit's own map of theme files (`@parasolui/tokens/theme-sheets`) needs Vite's
  `import.meta.glob`. Give the addresses yourself, `useThemeSheets({ nordDark: '/css/nordDark.css' })`
  or the `#parasol-theme-sheets` JSON in the page, or import `parasol-all-themes.css`. Otherwise a
  theme other than Light or Dark draws in its fallback and the console says why. Put
  `themeBootScript({ key })` in a `<script>` at the top of `<head>` yourself.
- **A page that reads a theme's tokens before showing it** (a canvas or chart reading
  `getComputedStyle` of `.<id>-mode`): wait for `loadThemeSheet(id)` first.
- **An app with a look on part of a page:** import `parasol-nested-looks.css` in place of
  parasol.css (see "Looks on part of a page").
- **The old behavior:** import `@parasolui/ui/styles/parasol-all-themes.css` in place of parasol.css.

An app's overrides of a theme's tokens keep working at the same specificity, since the theme files
sit before the app's CSS.

Measured on the bench (`apps/catalog/tests/first-load.spec.ts`, the fixture, 10 Mbps, 40 ms RTT,
4x CPU, median of 5, two runs each, load average 6–11):

| | Every theme | Light and Dark |
| --- | --- | --- |
| CSS before first rows (brotli) | 94.3 KB | 57.2 KB |
| CSS before first rows (unpacked) | 1,442.9 KB | 472.2 KB |
| Stylesheets parsed before first rows | 13–14 ms | 8 ms |
| Style recalculation before first rows | 86–95 ms | 87–88 ms |
| First rows | 1,532–1,557 ms | 1,492–1,494 ms |
| Reload in a saved theme (Nord Dark): first frame | white, then Nord | Nord |

Style recalculation doesn't move: rules for a theme that isn't shown cost little to match (their
selectors name a class <html> doesn't have), and the time goes on the page's own elements and the
custom properties every element inherits. What's left in the entry CSS (gzip, of about 64 KB): Light's
and Dark's tokens about 14 KB, Tailwind's utilities 12 KB, the components' own CSS 11 KB, the kit's
other rules 10 KB. Budgets: `cssKB` and `styleMs` in `apps/catalog/tests/perf/budgets.ts`.

## 9. Measured: memory against SQLite

Same dev server, same scenarios (`bench.mjs --store memory|sqlite`, 3 runs, medians; Learnsets'
table operations run once). Frame / settled in ms; heap after the step, MB (the bench keeps one page
across scenarios, so heap climbs through a run in both stores).

| Scenario | Memory | Heap | SQLite | Heap |
| --- | --- | --- | --- | --- |
| First load, first row | 5,820 | 611 | 2,373 | 88 |
| Switch to Learnsets | 6,020 / 6,032 | 700 | 143 / 1,033 | 138 |
| Switch to Encounters | 632 / 641 | 718 | 123 / 399 | 157 |
| Switch to Species | 549 / 554 | 731 | 440 / 445 | 177 |
| Learnsets: search, typed | 10,025 / 49,063 (key p95 12,284) | 1,947 | 688 / 2,580 (key p95 1,031) | 607 |
| Learnsets: relation filter | 3,619 / 3,790 | 2,142 | 719 / 887 | 810 |
| Learnsets: sort text | 6,021 / 6,190 | 2,357 | 1,558 / 2,181 | 407 |
| Learnsets: sort number | 5,066 / 5,227 | 2,517 | 776 / 1,409 | 584 |
| Learnsets: sort relation | 5,368 / 5,533 | 2,724 | 827 / 1,474 | 761 |
| Learnsets: group | 7,789 / 8,220 | 1,536 | not run: grouping is off over a query source | – |
| Learnsets: select all | 239 | 1,625 | 545 | 896 |
| Learnsets scroll fast / fling / thumb (frame p95) | 467 / 1,050 / 1,317 | 1,463 | 1,350 / 933 / 1,633 | 176–585 |
| Species (whole in both): sort number | 450 / 616 | 1,220 | 402 / 571 | 311 |
| Species (whole in both): search | 246 / 5,253 | 1,059 | 223 / 13,418 | 289 |
| Species as a query source (`?local=1000`): search | – | – | 198 / 3,199 (key p95 889) | 106 |
| Species as a query source: sort number | – | – | 172 / 547 | 291 |
| Open Wailord's page (212,459 words) | 1,564 / 1,815 | 891 | 495 / 1,231 | 386 |
| Close Wailord's page | 3,765 / 4,638 | 1,024 | 3,066 / 4,338 | 380 |

Against the goals at 4x CPU on Learnsets: the database answers every query in 0.7–30 ms (server),
but **no query's first frame is under 100 ms** (143 ms at best, 700–1,560 ms after a sort or
filter), first row at full speed is under 500 ms, and heap no longer grows with the table (88 MB
at load against 611 MB). What's left is the browser's work per change, below.

Two findings about where the line between whole and queried goes:

- **Searching a whole database that points into a queried one got slower** (Species search
  settled 13.4 s against 5.3 s): the kit's search formats every relation of every row, and
  Species' Learnsets lists name 387,803 records whose names aren't in the browser. Querying
  Species too (`?local=1000`) made its search settle in 3.2 s and its sorts' first frame 172–265 ms,
  at the cost of its board, gallery and graph.
- So the line isn't only size: a database whose rows carry long relation lists into a queried one
  is better queried too, unless it needs the layouts that need every row.

## Media: clips, video pages and clip galleries

The benchmark's Media database (122 clips cut from a public-domain 1936 short, served with Range
requests) and Species pages holding 1, 10 or 50 clips, pictures, YouTube video pages or a mix
(`src/lib/media.ts`; `?embeds=youtube` loads the real players, a local stand-in page otherwise). <!-- ref-ok: the benchmark app's code -->
`bench.mjs --only '^media/'`, 3 runs, medians, CPU 4x (1x in brackets where it differs). "Before" is
the kit as it was: a `<video preload="metadata">` per clip and a lazy `<iframe>` per video page.
`?media=before` turns the benchmark's playback settings and embed cards off, to compare by hand.

| Scenario | Before | After |
| --- | --- | --- |
| Open a page with 50 clips: requests, bytes | 52, 11.3 MB (8.7 MB) | 2, 229 KB |
| Open a page with 10 clips | 12, 2.0 MB (677 KB) | 2, 362 KB |
| Open a page with 50 video pages: players made, longest task | 50 iframes, 124 ms | none, 57 ms |
| Fast scroll, 50 video pages: frame p95, dropped, long tasks, bytes | 150 ms, 70%, 2,033 ms, 26 MB | 16.8 ms, 0.8%, 0, 182 KB |
| Fast scroll, mixed 50: frame p95, dropped, bytes | 117 ms, 46%, 9.8 MB | 16.7 ms, 0%, 1.6 MB |
| Fast scroll, 50 clips: dropped, players made | 0.8%, 50 at open | 0.8%, none |
| A clip played, then scrolled two screens away: still playing, CPU after | yes, 24 ms/s | paused, 1.8 ms/s |
| A video page played, then scrolled two screens away (scenario run alone) | still playing, 27–29 ms/s | paused, 2.1 ms/s |
| Open and close 20 media pages: heap kept after GC | 7.7 MB (4.0) | 0.5 MB |
| Layout shift as posters load (Fast 3G, 10 blocks) | 0.1 | 0.1, none after scroll |
| The clips' table (a clip in a picture property): requests, bytes, broken images | 82, 10.8 MB, 38 | 0, 0, 0 |
| A gallery of clips: open; fast scroll dropped | 242 requests, 5.6 MB; 8.4% | 245, 5.8 MB; 9.5% |
| A gallery with a `<video>` per card (an app's own `cardCover`, `?covers=player`) | 11.8 MB at open, 85% dropped in a fast scroll | not the kit's way |
| Seek in the 104 MB film | 23 ms, Range requests | same |
| Idle, nothing playing, 50 of anything | 1–2 ms/s | 1–2 ms/s |

What made the difference:

- **A poster, not a player.** A clip with a `poster` draws its still (a lazy `<img>`) and a Play
  button in a box its own shape (`width`, `height`), so nothing moves; the `<video preload="none">` is
  made on Play. `<video poster>` fetches every poster at once (it isn't lazy), and
  `preload="metadata"` fetches far more than metadata: 11 MB for 50 clips.
- **No players made while scrolling.** Making the player as a clip nears the screen
  (`loadClipsNearby`) dropped 20% of frames in a fast scroll at 4x, and 9% when put off to idle time,
  against none; so it's off by default. Play is one click either way.
- **Video pages as cards.** `<iframe loading="lazy">` still loads the whole player once it nears the
  screen: a fast scroll past 50 loaded 28 players (26 MB, two seconds of long tasks). A card (poster,
  title, who serves it: the parts AFFiNE BlockSuite's embed card has; BlockSuite still loads the
  player behind its card) makes the player only on Play, and keeps the title on the block.
- **Out of view, stop.** Chrome doesn't pause a clip scrolled away; `pauseOffscreen` does, and tells a
  video page's player to pause through YouTube's iframe API. `unloadEmbedsAfter` turns a player that
  has been far away that long back into its card, and it starts where it was.
- **One observer per distance, holding nothing.** Every block shares one IntersectionObserver per
  margin, with `scrollMargin` so it works inside the page's own scroller. Made inside the function
  that watches, its callback held the first block watched and with it a whole closed page (found with
  a heap snapshot); it's made in a function of its own now, with a test that the block is collected.
- **A clip in a data view is its still.** A cell or a card shows the clip's thumbnail and its length,
  and a double-click plays it in the lightbox. The card's badge is drawn by CSS on the cover: as two
  more elements and an icon per card it dropped 21–41% of frames in a fast scroll, against 7–16%.
  Hover previews weren't built: a `<video>` per card fetched 12 MB at open and 37–45 MB in a fast
  scroll, dropping 85% of frames.

What an app does, and what the kit now does:

| The app | The kit |
| --- | --- |
| Keeps a clip's `poster`, `width` and `height` with it (Markdown: `![video](src "title"){poster=… width=… height=…}`) | Draws the poster in the clip's shape, makes the player on Play |
| Gives `setEmbeds({ player, card })`: a still and a title for each video page (YouTube's own still is `i.ytimg.com/vi/<id>/hqdefault.jpg`) | Draws the card, makes the player on Play and plays it |
| Turns on `setPlayback({ pauseOffscreen: true, unloadEmbedsAfter: 60_000 })` | Pauses out of view, lets players go |
| Keeps clips in a picture property as `{ src, type: 'video/mp4', thumb, poster, duration }` | Shows the still and the length in cells and cards, plays it in the lightbox |
| Serves media with Range requests, the right type and a long cache | Fetches no clip before it's played |

Left for the app: the benchmark's Worker (`worker/src/files.ts`) has no `mp4` type and marks only <!-- ref-ok: the benchmark app's code -->
`sprites/` immutable, so clips served from R2 would go out as `application/octet-stream` without a
long cache; and the upload leaves out the 104 MB film (a Worker body is capped at 100 MB). The bench
reads every Chrome process's CPU, which jumps to 40–80 ms/s in about one window in five whatever the
page holds (before and after alike), so read idle CPU from the medians and the main-thread time. Run after the clip scenario on the
same tab, the video-page one reads a steady 74 ms/s once paused, though by hand in the same order
the page's main thread does 0.2 ms/s (3.6 still playing on `?media=before`); run alone it reads 2.1.

## Rows your app reads again

An app that keeps its rows in files or a database reads them again after a change, and gets new objects
for rows that say what they said before. A list tells rows apart by the object, so each one it shows is
drawn again. `keepSame` (`@parasolui/ui/merge-values`) puts the old objects back where nothing changed:

```ts
folders = keepSame(folders, await readFolders(), (f) => f.id)
```

If nothing differs at all it returns the old list, so nothing that follows `folders` runs either.

It reads every row to compare them, so what it saves depends on the list. One row of n changed
(Chromium, a laptop, no throttling; time to the end of drawing, the median of 9):

| | Rows drawn | Time |
| --- | --- | --- |
| Sidebar, 300 items | 300, to 1 | 0.6 ms, to 0.2 |
| Sidebar, 3,000 items | 3,000, to 1 | 7.3 ms, to 1.4 |
| ListPane, 1,000 rows | 24, to 1 | 0.3 ms, to 0.4 |
| ListPane, 10,000 rows | 24, to 1 | 0.4 ms, to 1.6 |

ListPane and DataTable draw only the rows on screen, so give a long list its new rows as they are, unless
its rows are costly to draw or something else follows the list.

`TreeList` draws every row it has on the page again when anything in the tree changes, since a row may
show something changed in place. Nodes from `ReactiveTree` never change in place, so with those pass
`immutable`: a letter in one title then draws one row, not 120.

## The command palette over many records

By default the palette lists what it's given: an action's `page` (every note, for Open note…) is
called each time ⌘K opens, so its rows can be found among the commands, and `finds` is searched as a
list. Both can do less.

- **A long page gives its first rows.** `page` is called with how many rows are needed now. Answer
  with that many and `more: true`, and the rest are asked for only when someone nears the end of the
  list, types, or has one of them in Recent:

  ```ts
  actions.register({
  	id: 'note.open',
  	label: 'Open note…',
  	page: (limit) => Object.assign(newest(limit).map(noteRow), { more: !!limit && notes.length > limit }),
  	run() {},
  })
  ```

  With a `search` on the action, typing on the page asks that and never the whole list. With
  `pageSearched: false` as well, typing among the commands doesn't either: give the notes as `finds`.
- **`finds` can be a function.** It gets what's typed and how many rows to show, and answers with
  those rows, best first (or a promise of them): the app's own index or database does the finding,
  and no row is made that isn't shown.

  ```svelte
  <CommandPalette {actions} bind:open finds={(query, limit) => findNotes(query, limit).map(noteRow)} />
  ```

An answer that isn't a promise shows with the letter that asked for it. Of two answers still coming,
only the later one shows.

Measured with 100,000 notes and 60 commands (Chromium, a laptop, no throttling; main-thread time to the
next frame, the median of 9):

| | Rows made | Open | First letter | Open on the page |
| --- | --- | --- | --- | --- |
| `page` gives every note | 100,000 | 27 ms | 22 ms | 38 ms |
| Its first rows | 50, then 100,000 | 9 ms | 34 ms | 9 ms |
| The same with `pageSearched: false` | 50 | 9 ms | 2 ms | 9 ms |
| `finds` as a list | 100,000 | 21 ms | 10 ms | |
| `finds` as a function | what's found | 9 ms | 4 ms | |

At 1,000 notes all of them take 7 to 10 ms to open and 2 to 3 ms a letter, so the plain list is fine there.

## Limits in the kit

What kept SQLite's 2–30 ms from becoming a fast screen, and what a query source can't do yet.

- **Views over a query source work by position, not from an array of every id.** A source with
  `total`, `rowAt(i)` and `positionOf(id)` (DataSource's positional rows; QuerySource and
  PagedSource have them) gives the views a RowOrder whose item i is a held row or a stand-in;
  RowWindow lays it out arithmetically (a settled height plus the measured exceptions) and caps the
  scroller at 15,000,000 px, scaling the scroll position past that. Table and List build items only
  for the drawn range; new rows draw as text first and turn into full rows a 5 ms batch a frame.
  A sort, filter or search on Learnsets (387,803 rows) now draws its first frame in 80–93 ms at 4x
  (was 280–312), and a fast scroll's frame p95 is 50–67 ms (was 583). A 5,000,000-row source keeps
  the same heap and DOM as a 50,000-row one; its frames run about one 16 ms frame slower, as the
  scaled scroll moves the drawn rows every frame (a relative scroll mapping would fix that).
- **No grouping, board, gallery, calendar, graph or calculations** over a query source: the view
  model's paged path asks for rows only. `core/sql` already answers groups with counts and
  summaries over the whole query (tested against the in-memory query); the view model needs to ask
  for them (`QueryRequest.group`, `summaries`) and the table to draw groups of stand-ins.
- **Select all** over a query source selects every row the query matches, less those ticked off
  (`ViewSelection.all` / `except`), until the query changes. The bulk bar counts them, but Set
  property and Delete act on rows by id, so they're disabled with a reason until the source takes
  a change to every row a query matches.
- **Adding and removing rows** aren't wired (writes are cell edits and page bodies).
- **A row's page reads its document once**, so ItemPage waits for `bodyLoaded` before drawing the
  editor (a new optional `DataSource.bodyLoaded`).
- **Find in page** (the browser's ⌘F) reaches only what's drawn: rows, cards, groups' rows and
  board columns outside the window aren't in the page until scrolled to. The view's own search
  covers every row.
- **Rows outside the window** would close an open page: ViewHost checked `rows.includes(id)`. It
  now asks `hasRow` (a new optional `DataSource.has`).
