# Notes demo

A plain note-taking app built on the kit: a sidebar of folders (which nest, each with an icon and a
color), the notes in the picked folder (newest first), the open note's page, and its headings. ⌘K
opens a command bar with every command, every folder and every note. Its content ships in
`seed.json`, in this folder.

- **Folders.** Pointing at a folder that holds others swaps its icon for a chevron that opens or
  closes it; → and ← do the same from the keys, and ← on a closed folder goes up to the one it's in.
  Right-click a folder (or its ⋯) for Rename, Change Icon, New Subfolder and Delete. New Folder is
  the + at the end of the Folders heading, there while the heading is pointed at. The Folders and
  Tags headings fold their rows away, kept in the browser. Deleting a folder deletes the folders inside it and their
  notes too, as Apple Notes does; Undo puts everything back.
- **Icons.** Change Icon, or a click on the folder's icon at the top of the notes column, opens the
  kit's icon picker; its Color sets the icon's color, drawn on a tile of that color in the sidebar
  and the header, and in that color in the breadcrumb.
- **Tabs.** A click on a note opens it in the open tab; Open in New Tab (the note's right-click
  menu, ⌘K), ⌘-click or a middle-click opens another. The tab bar shows from two tabs on. Closing
  the last tab leaves no note open.
- **Several notes at once.** ⇧-click takes in the notes between, ⌥-click adds or takes off one (⌘-click
  opens a tab), ⇧↑ ⇧↓ and ⌘A work from the keys. A bar at the foot of the notes column then moves or
  deletes them all, as does the right-click menu; Undo puts them back.
- **The left panes**, in three layouts (Ulysses'): the sidebar open, the notes list and the note;
  the sidebar as a rail of folder icons (each named in its tooltip, a folder with subfolders opening
  a menu of them); or the note alone. The sidebar's own button switches it between open and the
  rail. The button first in the note's bar hides the notes list and the sidebar together, and shows
  them again with the sidebar as it was. ⌘1, ⌘2 and ⌘3 pick a layout.
- **The note's bar.** Where the note sits (each folder from the top, then the note; a folder in it
  is a link to that folder), then Bookmark, Focus Mode, the ⋯ menu and, while the headings pane is shut, the button that
  opens it. On a phone: Back to the folder, the note's title, Headings and the ⋯ menu, which has Bookmark.
- **Writing modes**, the kit's, in the ⋯ menu and ⌘K: Focus Mode (the sidebar and the side panes
  step away), Hemingway Mode and Paper Mode (both for the open note; Paper's desk is the kit's
  painting, loaded only when Paper Mode is on). Paper Mode is kept on the note, so the welcome note
  ships with it on.

## Files

- `App.svelte`: the sidebar, panes, lists, menus, toasts, and the commands (one `ActionRegistry`
  that the menus, buttons, shortcuts and the ⌘K command bar all run).
- `Settings.svelte`: the Settings dialog (General: Show Headings, Export, Reset; Appearance: Theme).
- `theme.svelte.ts`: the theme, kept by the kit under `parasolui-site:theme`. It sets classes on
  `<html>`, so the landing page around the demo follows it.
- `NotePage.svelte`: the open note (PageShell and PageEditor). It loads after the lists.
- `store.svelte.ts`: the data, saving it in the browser, Export and Reset.
- `paper.ts`: Paper Mode, with the kit's painting as the desk when none was picked.
- `pictures.ts`: what happens to an image pasted or dropped into a note.
- `seed.json`: the content every visitor starts with.

## Writing the demo content

The sample notes are read on phones and on desktops, so what they say has to be true on both: name a
part or a menu ("Settings", "a note's menu"), not where it sits ("on the left"), a hover or a drag
handle, and keep shortcuts under a heading that says they need a keyboard.

1. Run the site (`npm run dev` in `apps/site`) and open `http://localhost:5880/demos.html?demo=notes`.
2. Write: add, rename and delete folders and notes, type and paste into the pages. Everything is
   saved in this browser's localStorage, under the key `parasolui-site:notes-demo`, a moment
   after each change. Reloading keeps it.
3. When it's ready, open **Settings › General** (at the foot of the sidebar) and choose **Export**,
   or press ⌘K and run **Export data**. The browser downloads `seed.json`.
4. Replace `apps/site/src/demos/notes/seed.json` with the downloaded file and commit it. The file
   needs no editing: it is the same format, tab-indented.

The selected folder and note are saved too, so the demo opens where it was when you exported.

To start over from the shipped content, choose **Reset** under Reset to sample data in
Settings › General, or run **Reset to sample data** from ⌘K. It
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

A folder may also have, all optional (a folder without them is a closed top-level folder with the
folder icon, so older saved copies and seeds load as they are):

- `icon`: the kit's icon value, `{ "type": "icon", "name": "lucide:star", "color": "blue" }`
  (`color` is one of the kit's hues), or an emoji (`{ "type": "emoji", "emoji": "🚀" }`) or image.
- `parent`: the id of the folder it sits in.
- `open`: `true` while its subfolders show in the sidebar.

## Shortcuts

They work only while the demo has focus or was the last thing clicked, so they never take keys
from the rest of the page. ⌘K command bar, ⌥⌘N New Note, ⌥⇧⌘N New Folder, ⇧⌘\ Show or Hide
Headings, ⌘\ Collapse or Expand Sidebar, ⌥⌘\ Show or Hide Notes List, ⌘1 ⌘2 ⌘3
the layouts, ⌘, Settings, ⇧⌘M Focus Mode, ⌥⌘E Hemingway Mode, ⌥⌘P Paper
Mode. In the sidebar, ↑ ↓ move between folders, → opens a closed folder that holds others and
otherwise goes to the notes (as Enter does), ← closes an open folder or goes up to its parent, F2
renames; ← in the notes goes back to the folder.

## Credits (Paper Mode's desk)

[Coastal Scene with Criccieth Castle](https://dams.birminghammuseums.org.uk/assetbank-birminghammuseums/action/viewAsset?id=9527). Photo by Birmingham Museums Trust, licensed under CC0.
