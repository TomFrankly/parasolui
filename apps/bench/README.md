# Parasol Bench

Public-domain collections on Parasol UI's data views: a reference app, and a test bench for
speed at size, on data anyone may host.

| Sidebar section | Pages |
|---|---|
| Artworks | Artworks (Art Institute of Chicago, CC0), Artists, Styles, Subjects, Techniques and materials, Places, Centuries |
| Books | Books (Project Gutenberg, each with its full text), Authors, Subjects, Places, Centuries |
| YouTube | Videos (embeds that load only on play), Channels, Playlists, Playlist items |
| Videos | Films (public-domain shorts as files), Cast and crew |
| Earthquakes | Earthquakes (USGS, about 500,000 rows), Places |

Each page has saved views (table, gallery, board, list, and calendar for dated ones), a page per
row with its links shown both ways, search, sort, filter and group. Pages share collections: People
is one collection, shown as Artists, Authors, and Cast and crew. The collections, the pages and
their starting views are in `src/lib/schema.ts`.

At the foot of the sidebar, Settings (⌘,) turns Paper Mode, Hemingway Mode and Focus Mode on for
every row's page and rebinds shortcuts, and Theme opens the theme picker beside it. Both are kept
in this browser. The Settings dialog's code loads the first time it's opened or pointed at.

## Run it

```bash
npm run dev -w bench
```

It opens on http://localhost:5870. `npm test -w bench` runs its tests.

`BENCH_BASE` sets the path the app is served under (`BENCH_BASE=/demo/`); unset, the build works
from any folder.

## Deploy

The bench is deployed to Cloudflare from `deploy/`: the app as static assets under the path in
`deploy/site.json`, its data on R2 on a host of its own. `deploy/upload-data.mjs` uploads a dataset
version once; `.github/workflows/deploy-bench.yml` deploys the app on a merge to `main`, after
approval. [Deploy a static app](../../docs/deploy-static-app.md) has the whole recipe.

## The data

None of the data is in the repo. The app reads it from `BENCH_DATA_URL`:

- unset: the folder `apps/bench/data`, which git ignores. Put the data there, or link to a copy
  elsewhere: `ln -s /path/to/bench-data apps/bench/data`
- a folder (absolute, or relative to where you run npm): the dev server serves it at `/data`
  without copying it
- an `https://` address: the app fetches from there

The folder holds `manifest.json`, which lists every data file with its size and SHA-256, and
`index.json`, which lists the collections. Each collection is one file, or parts of a fixed number of
rows (`partRows`) once it's over 2 MiB:

```jsonc
// manifest.json
{ "version": "bench v3", "entries": [{ "path": "books/part-000.json", "size": 123, "sha256": "…" }], "media": { "path": "media.json", "files": 20000, "bytes": 3900000000 } }
// index.json
{
	"counts": { "artworks": 5000, "earthquakes": 501818 },
	"kinds": { "artworks": "artwork" },
	"files": {
		"artworks": { "format": "rows", "partRows": 500, "parts": ["artworks/part-000.json", "…"], "pageText": { "fields": ["description"], "rows": 50, "parts": ["artworks/text/000.json", "…"] } },
		"places": { "format": "rows", "path": "places.json" },
		"earthquakes": { "format": "columns", "partRows": 10000, "parts": ["earthquakes/part-000.json", "…"] }
	},
	"relations": [{ "a": "artworks", "af": "artists", "b": "people", "bf": "artworks" }]
}
// a "rows" file
{ "offset": 0, "rows": [{ "id": "1", "values": { "name": "…", "artists": ["person:7"], "image": { "src": "./data/media/…webp", "thumb": "./data/media/…webp", "color": "#8a7560" } } }] }
// a "columns" file (the row id is columns.id[i])
{ "offset": 0, "count": 10000, "columns": { "id": ["a", "b"], "name": ["…", "…"] } }
// a page-text file: long text a row's page shows, for `rows` rows in the collection's order
{ "offset": 0, "rows": { "1": { "description": "…" } } }
```

A link is `<kind>:<id>` (`person:7`), stored on one side of its relation: `relations` names it
(`artworks.artists`), and the app works out the other side (`people.artworks`) once both
collections have loaded (`src/lib/relations.ts`). Earthquakes load when a page in their section opens,
so until then a place has only its `earthquakeCount`, and its page says its earthquakes haven't
loaded. If a collection can't be loaded, a bar says so with Try again, and the pages it links to say
which of their links they can't list. Long text shown only on a row's page (an artwork's description
and histories, a book's summary, a video's description) is fetched when that page or its hover card
opens, one small file at a time; a file that failed is fetched again when its page is opened again. File
paths start with `./data/`, for the folder served at `/data`. `media.json` lists the media files;
the app doesn't fetch it.

`scripts/bench-v2.mjs` makes this layout from a bench v1 folder (`node apps/bench/scripts/bench-v2.mjs
<v1 folder> <new folder>`): it checks that every link it drops is one the other side gives back, and
links the v1 folder's media rather than copying it. Fields nothing shows (an artwork's
`shortDescription`, a book's `excerpt`) are left out of v2. Rows named in its `FEATURED` list go first in
their collection, so a first view, which shows the first rows of the first part, includes them. It writes
the version named in its `VERSION` (bench v3 now): a published version never changes, so a change to
the data or its order is a new version in a new folder, and a new `data.dataset` in `deploy/site.json`.
The app still reads v1, which stores both sides and keeps the long text in the rows.

A picture's `thumb` is its small copy (400 px wide) for cards and cells, and `color` its main color,
which a card shows until the picture has loaded. Pictures from elsewhere (Wikimedia Commons
portraits, YouTube avatars) get their thumbnail from their own server, at the same width.

On start the dev server checks the folder against its manifest and media list (every file there, at
the size it lists), and the app checks each file's size and SHA-256, and each collection's row count, as it
loads it. Either one says what doesn't match.

To try it without the full data, use the tiny fixture the tests use (`scripts/make-fixture.mjs`
writes it):

```bash
BENCH_DATA_URL=apps/bench/fixture npm run dev -w bench
```
