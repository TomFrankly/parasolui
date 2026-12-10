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

## Run it

```bash
npm run dev -w bench
```

It opens on http://localhost:5870. `npm test -w bench` runs its tests.

## The data

None of the data is in the repo. The app reads it from `BENCH_DATA_URL`:

- unset: the folder `apps/bench/data`, which git ignores. Put the data there, or link to a copy
  elsewhere: `ln -s /path/to/bench-data apps/bench/data`
- a folder (absolute, or relative to where you run npm): the dev server serves it at `/data`
  without copying it
- an `https://` address: the app fetches from there

The folder holds `manifest.json` lists every file, `index.json` lists the
collections, and each collection is one file or several parts:

```jsonc
// manifest.json
{ "version": "bench v1", "entries": [{ "path": "books.json", "size": 123, "sha256": "…" }] }
// index.json
{
	"counts": { "artworks": 5000, "earthquakes": 501818 },
	"kinds": { "artworks": "artwork" },
	"files": {
		"artworks": { "format": "rows", "parts": ["artworks/part-000.json", "artworks/part-001.json"] },
		"books": { "format": "rows", "path": "books.json" },
		"earthquakes": { "format": "columns", "parts": ["earthquakes/part-000.json"] }
	}
}
// a "rows" file
{ "rows": [{ "id": "1", "values": { "name": "…", "artists": ["person:7"], "image": { "src": "./data/media/…webp", "thumb": "./data/media/…webp", "color": "#8a7560" } } }] }
// a "columns" file (the row id is columns.id[i])
{ "offset": 0, "count": 100000, "columns": { "id": ["a", "b"], "name": ["…", "…"] } }
```

A link is `<kind>:<id>` (`person:7`), stored on both sides. File paths start with `./data/`, for
the folder served at `/data`.

A picture's `thumb` is its small copy (400 px wide) for cards and cells, and `color` its main color,
which a card shows until the picture has loaded. Pictures from elsewhere (Wikimedia Commons
portraits, YouTube avatars) get their thumbnail from their own server, at the same width.

On start the dev server checks the folder against its manifest (every file there, at the size it
lists), and the app checks each file's size and SHA-256, and each collection's row count, as it
loads it. Either one says what doesn't match.

To try it without the full data, use the tiny fixture the tests use (`scripts/make-fixture.mjs`
writes it):

```bash
BENCH_DATA_URL=apps/bench/fixture npm run dev -w bench
```
