# Parasol Bench

Public-domain collections on Parasol UI's data views: a reference app, and a test bench for
speed at size. It replaces FlyUI's PokéBench with data anyone may host.

| Sidebar section | Pages |
|---|---|
| Artworks | Artworks (Art Institute of Chicago, CC0), Artists, Styles, Subjects, Places, Centuries |
| Books | Books (Project Gutenberg), Authors, Subjects, Centuries |
| YouTube | Videos (embeds that load only on play), Channels, Playlists, Playlist items |
| Videos | Films (public-domain shorts as files), Cast and crew |
| Earthquakes | Earthquakes (USGS, about 500,000 rows) |

Each page has saved views (table, gallery, board, list, and calendar for dated ones), a page per
row with its links shown both ways, search, sort, filter and group. Pages share collections: People
is one collection, shown as Artists, Authors, and Cast and crew. The collections, the pages and
their starting views are in `src/lib/schema.ts`.

## Run it

```bash
npm run dev -w bench
```

It opens on http://localhost:5870. In Dev Hub it's `parasol-bench`.

## The data

None of the data is in the repo. The app reads it from `BENCH_DATA_URL`:

- unset: the folder `~/Documents/Dev/test-data/bench/app`
- a folder (absolute, or relative to where you run npm): the dev server serves it at `/data`
  without copying it
- an `https://` address: the app fetches from there

The folder holds `manifest.json` and one file per collection:

```jsonc
// manifest.json
{
	"version": "bench v1",
	"collections": { "artworks": { "file": "artworks.json", "rows": 5000, "bytes": 123, "sha256": "…" } },
	"files": [{ "path": "media/artworks/thumb/1.webp", "bytes": 456 }]
}
// artworks.json ({ "rows": [...] }, or one row per line in a .ndjson file)
{ "rows": [{ "id": "1", "values": { "name": "…", "artists": ["person:7"], "image": "media/…webp" } }] }
```

A link is `<kind>:<id>` (`person:7`). The data needs only one side of a link: the app fills in the
other (`back` in `schema.ts`). Picture and file paths are relative to the data's folder.

On start the dev server checks the folder against its manifest (every file there, at the size it
lists), and the app checks each collection's size, row count and SHA-256 as it loads it. Either
one says what doesn't match.

To try it without the full data, use the tiny fixture the tests use:

```bash
BENCH_DATA_URL=apps/bench/fixture npm run dev -w bench
```
