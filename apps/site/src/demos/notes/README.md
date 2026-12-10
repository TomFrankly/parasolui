# Notes demo

A plain note-taking app built on the kit: folders, the notes in the picked folder (newest first),
the open note's page, and its headings. Its content ships in `seed.json`, in this folder.

## Files

- `App.svelte`: the panes, lists, menus and toasts.
- `NotePage.svelte`: the open note (PageShell and PageEditor). It loads after the lists.
- `store.svelte.ts`: the data, saving it in the browser, Export and Reset.
- `pictures.ts`: what happens to an image pasted or dropped into a note.
- `seed.json`: the content every visitor starts with.

## Writing the demo content

1. Run the site (`npm run dev` in `apps/site`) and open `http://localhost:5880/demos.html?demo=notes`.
2. Write: add, rename and delete folders and notes, type and paste into the pages. Everything is
   saved in this browser's localStorage, under the key `parasolui-site:notes-demo`, a moment
   after each change. Reloading keeps it.
3. When it's ready, open the **⋯** menu above the folders and choose **Export data**. The browser
   downloads `seed.json`.
4. Replace `apps/site/src/demos/notes/seed.json` with the downloaded file and commit it. The file
   needs no editing: it is the same format, tab-indented.

The selected folder and note are saved too, so the demo opens where it was when you exported.

To start over from the shipped content, choose **Reset to sample data** in the same menu. It
offers Undo for a few seconds.

## How the version works

`seed.json` has a `version` number, and so does the copy saved in a browser.

- **Export** writes a version one higher than both the saved copy's and the shipped seed's, and
  gives the saved copy the same number, so the two match.
- **When the demo loads**, it uses the saved copy, except when the shipped seed's version is higher
  and newer seeds may win here:
  - in a production build (the published site), always;
  - in development, only with `?fresh` in the address
    (`demos.html?demo=notes&fresh`).

So a visitor who saved an older copy gets the new content as soon as a seed exported later is
published, while writing in progress on your machine is never replaced by a seed dropped into the
repo. In development, a saved copy wins until you add `?fresh` or choose Reset to sample data.

Visitors' own edits are replaced when a newer seed is published; that is intended.

## Images

The editor keeps an image inside the note as a data URL (there is no server). `pictures.ts`
scales a photo or screenshot down to 1600 px on its longer side and saves it as WebP, which keeps a
typical one at 50 to 250 KB. GIFs and SVGs are kept as they are, up to 1.5 MB each. Videos are
refused.

Images go into `seed.json` with everything else, and the seed is part of the demo's JavaScript, so
each one adds its size to what a visitor downloads when they open the demo. A few screenshots are
fine; a dozen photos would make the demo slow to open. The browser's storage holds about 5 MB for
the whole site: if a save fails, the demo says so, and Export still has everything on screen.

## The format

```json
{
	"version": 1,
	"folders": [{ "id": "f-start", "name": "Getting Started" }],
	"notes": [
		{
			"id": "n-1",
			"folder": "f-start",
			"title": "Welcome to Notes",
			"created": "2026-12-10T15:00:00.000Z",
			"edited": "2026-12-10T15:00:00.000Z",
			"doc": { "type": "doc", "content": [] }
		}
	],
	"selected": { "folder": "f-start", "note": "n-1" }
}
```

`doc` is the page editor's JSON (`null` for an empty page). The list shows notes by `edited`,
newest first, and shows its date.
