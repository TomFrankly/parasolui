# Database demo

Artworks and pictures: [Art Institute of Chicago](https://www.artic.edu/open-access), public domain (CC0).
Artists: [Wikidata](https://www.wikidata.org/) (CC0), through the Parasol Bench.

`artworks.json` is the Parasol Bench's first 100 artworks (see `apps/bench/README.md`), the rows the
landing page's Data views section starts on; `artists.json` is the people who made them (the bench's
people, with their nationality, birthplace and movements by name). An artwork's `artists` holds its
artists' ids, which the demo turns into its Artist reference. The demo shows the bench's own pictures where the
bench's data is served; the small copies in `apps/site/public/demos/data/` are for a build without it. To make them again from the bench's data:

```bash
node apps/site/src/demos/data/make-data.mjs [bench data folder]   # needs ImageMagick (`magick`)
```
