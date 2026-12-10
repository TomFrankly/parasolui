# Database demo

Artworks and pictures: [Art Institute of Chicago](https://www.artic.edu/open-access), public domain (CC0).

`artworks.json` and the pictures in `apps/site/public/demos/data/` are a small, varied set of the
Parasol Bench's artworks (see `apps/bench/README.md`). To make them again from the bench's data:

```bash
node apps/site/src/demos/data/make-data.mjs [bench data folder]   # needs ImageMagick (`magick`)
```
