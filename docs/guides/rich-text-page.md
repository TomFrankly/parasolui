---
title: Add a rich-text page
summary: Put the page editor in an app, save what people write as JSON or Markdown, and handle a page that changes in two places at once.
parts: [PageEditor]
status: ready
---

`PageEditor` is a page of text blocks, with the `/` menu, the format bar and block grips built in. You give it a page and it hands back a new one each time someone stops typing. Where the page is stored is up to you.

## Save a page

```svelte
<script lang="ts">
	import { PageEditor } from '@parasolui/editor'

	let { note, save }: { note: { id: string; body: unknown }; save: (id: string, body: unknown, options?: { keepalive: boolean }) => void } = $props()
</script>

{#key note.id}
	<PageEditor
		id={note.id}
		doc={note.body}
		onchange={(doc, id) => save(id, doc)}
		onexit={(doc, id, reason) => save(id, doc, { keepalive: reason === 'closing' })}
	/>
{/key}
```

- `onchange` runs 400 ms after typing stops, and at least every 1.5 seconds while typing goes on. If it throws, the editor tries again.
- `onexit` gets what `onchange` hasn't had yet when the tab closes or is hidden. A request sent while the tab closes needs `keepalive`, or the browser drops it.
- Show the editor once the page has loaded, not before with an empty `doc`.
- If you take the document from the editor's view yourself, save `docJSON(doc)`, not `doc.toJSON()`.

### Save only the blocks that changed

`onchange` gets the whole page each time. To send or store only what changed, use its third argument, `{ from, to, blocks }`: put `blocks` in place of the page's blocks from index `from` up to `to`, which isn't included.

```ts
function save(id: string, doc: unknown, change?: PageChange) {
	if (change) return patch(id, { base: revision, ...change })
	return put(id, doc)
}
```

The change is to the page the call before gave you or, the first time, to the page the editor opened with. Save the whole `doc` when:

- There is no `change`. That's after a new `doc` came in, after an `onchange` that threw, and the first time for a page whose blocks weren't saved by this editor yet, such as one with no block ids.
- Your stored page isn't the one the change was made to, for example because another tab saved it. Keep a revision number and check it where you store the page.
- The last save failed.

`onexit` gets the change as its fourth argument. Browsers send at most 64 KB from a tab that is closing, which a long page's JSON is over and one block's isn't.

For a very long page, set `output="node"` too. The editor then hands over its document without writing the page's JSON, and `docJSON(block)` gives the JSON of each block that changed.

## When the page changes somewhere else

Another tab, another device or a sync can change the page while it's open. Pass the new version as `doc`, and the editor puts the two together:

- Changes to different blocks are both kept.
- If both sides changed the same block, the words typed here stay, and a notice shows the other version with **Keep both** and **Keep mine**. To show it your own way, take it from `onconflict` and return `true`.
- Until someone answers that notice, the page you're handed has both versions, one under the other. If the page or the tab closes first, neither is lost. **Keep mine** saves the page again without the other one.
- A copy of something the editor saved a moment ago is ignored, so a slow store can't take out newer words.
- Undo takes back what was typed here, not what came in.

The code that puts two versions together loads after the page has shown. If it can't load, for example offline, the editor saves nothing over the version that came in. A notice says that what was typed isn't saved, with **Save mine instead**, and the editor tries again when someone types or the connection returns.

If the page or the tab closes before that code has loaded, or is hidden, the editor hands over your page with the other version's changed blocks added. Nothing is left out, but a block both sides changed is there twice, and a block deleted on one side can come back.

To put back an older version on purpose, such as one from a version history, open it as a new page: change the `{#key}` too. Otherwise, the editor can take it for a late copy of its own save.

## Pages the editor can't read

A page saved by a newer version of your app can hold things this version doesn't know. The editor keeps an unknown block, mark or attribute as it was and writes it back, and the rest of the page can be edited. If it can't read the page at all, the page opens read-only, and nothing is saved over it.

To check a page yourself, `readDoc(schema, json)` returns `unread`, the attributes it doesn't know, and `readOnly`.

## Check files before you keep them

Your uploader gets each file already cleaned: typed by its bytes rather than its name, an SVG without its scripts, a photo or a video without the place it was made, and a safe name. A page named as a picture is turned away, and so is an SVG that can't be cleaned. Any other kind of file comes through, whatever its size, so refuse what your app doesn't take:

```ts
const upload = async (file: File) => {
	if (!file.type.startsWith('image/')) throw new Error('Only pictures can be added here')
	return store(file)
}
```

The message of an error you throw is shown to the person. To check files yourself, set `raw: true` beside `upload`, and your uploader gets each file as it was dropped, scripts and all. Pass it through `cleanFile` or `takeFiles` from `@parasolui/uploads` before you keep it:

```ts
const services = { uploads: { upload, raw: true } }
```

Check the file again on your server, since anyone can call it without your app, and send stored files with the headers `headersFor` gives, from a host other than your app's.

## Keep where a photo was taken

Phones write the place into each photo and video, and the kit takes it out before your app gets the file. Some apps need it: a photo map, a travel journal, a field survey. To keep it in the page editor, set `metadata: 'keep'` beside your uploader:

```svelte
<PageEditor id={note.id} doc={note.body} services={{ uploads: { upload, metadata: 'keep' } }} />
```

> [!WARNING]
> Anyone who can open the file can then read where it was taken, often to within a few meters.

`metadata` has three levels, the same everywhere:

| Level      | What goes                                                                              |
| ---------- | -------------------------------------------------------------------------------------- |
| `location` | The place, and the notes and captions that can name it. This is the default            |
| `all`      | Everything but what drawing or playing the file needs, such as the camera and the date |
| `keep`     | Nothing. Files are still checked, and an SVG still loses its scripts                   |

Files your code checks itself take it in their rule:

```ts
import { cleanFile } from '@parasolui/uploads'

const photo = await cleanFile(file, file.name, { kinds: ['image', 'photo', 'video'], metadata: 'keep' })
```

Everywhere else a person adds a file, it's a setting beside the one that hands you the file:

| Where                                   | Setting                                     |
| --------------------------------------- | ------------------------------------------- |
| Every page editor                       | `setUploader(upload, { metadata: 'keep' })` |
| `ChatComposer`                          | `metadata="keep"`, beside `onfiles`         |
| `Cover` and `PicturePicker`             | `metadata="keep"`, beside `onupload`        |
| `PageShell`                             | `coverMetadata="keep"`                      |
| Pictures and covers in a database's row | `source.pictureMetadata = 'keep'`           |
| `takeFiles`, `SourceBrowser`            | `metadata: 'keep'` in the rule              |

Pictures picked for an icon or a page's paper always lose their place.

> [!NOTE]
> The kit takes the place out of JPEG, PNG, WebP, AVIF, HEIC, MP4, MOV and M4V files. A TIFF, PSD, PDF or WebM keeps whatever it says about itself, so refuse those or clean them on your server if that matters.

## Load linked pictures through your server

The kit includes no proxy. If you want linked pictures to come through a server, you write and run it yourself, and the page editor sends the addresses there.

A picture linked from another site loads from that site, which then learns the reader's IP address and when they opened the page. The editor asks for pictures with no referrer, but that only hides which page they were on. When your own server fetches the picture instead, the other site sees the server.

`services.mediaPaths` turns what a page stores into the address the browser loads, and back. Here `url` sends only http(s) addresses on other hosts through the app's route, and `path` turns the route's address back into the picture's own, so a pasted copy is stored as the original:

::file[packages/editor/src/guide/media-paths.ts#paths]

Pass it to one editor as `services={{ mediaPaths }}`, or to every editor with `setMediaPaths(mediaPaths)` from `@parasolui/editor/schema` before a page opens. `PagePreview` and HTML made from the schema read only the second.

> [!CAUTION]
> A route that fetches any address for anyone is a security hole. Strangers can use it to reach machines inside your network and to send traffic in your name.

The route has to:

- Answer only people who are signed in, or addresses your server signed.
- Fetch only `http:` and `https:` addresses.
- Look up the host, refuse private and internal addresses (`localhost`, `10.0.0.0/8`, `169.254.169.254` and the rest, in IPv6 too), and connect to the address it checked. Do it again for every redirect.
- Stop at a size and a time you set.
- Send on only PNG, JPEG, GIF, WebP and AVIF, read from the bytes rather than from the other site's headers. Refuse SVG, which can hold scripts.
- Answer with that type, `X-Content-Type-Options: nosniff` and a `Cache-Control` header.
- Send the other site none of the reader's cookies or headers, and send none of its headers back.

These don't go through `mediaPaths.url`:

- **Covers and page icons**, and pictures in a database's cards and properties. They load from the address you give them. To use the route, change the address before you pass it in, and back when you save it.
- **Icons from an icon set** that aren't in your app, which come from Iconify's servers. A page link's picture icon does go through the route.
- **Players for video pages** such as YouTube, which load in a frame from that site when someone plays them, or as the page shows if you set no `embeds.card`. The still on a video page's card does go through the route.

Clips do go through `url`, but the example leaves them out because its route sends only pictures. They load from the other site, and a `<video>` can't be told to send no referrer, so set the `Referrer-Policy` header for your app. A link's hover card loads nothing.

## Files that finish late

A picture or a file keeps its place while it uploads, even if someone moves or deletes the block it was next to. If the page closes first, the file is stored but has no page to go on. The editor calls `services.uploads.unplaced(file, src)`, so you can offer it to the person or delete it.

## Keep pages as Markdown files

Open a file with `openMarkdown`. It gives the page, and a `write` that turns each save back into the file:

```svelte
<script lang="ts">
	import type { Node } from 'prosemirror-model'
	import { PageEditor } from '@parasolui/editor'
	import { openMarkdown } from '@parasolui/editor/markdown'
	import { schema } from '@parasolui/editor/schema'

	let { file, save }: { file: string; save: (text: string) => void } = $props()

	const open = openMarkdown(file, schema)
</script>

<PageEditor initialDoc={open.doc} output="node" onchange={(page) => save(open.write(page as Node | null))} />
```

Every block that didn't change keeps its own text in the file, whatever its style: `*` bullets, a title underlined with `===`, three blank lines in a row. Only the blocks that were edited are written, so a save costs about the same on a long page as on a short one, and undoing an edit brings the file's text back. A page that is one long outline, table, quote or paragraph is the exception: a change in it reads all of that block again.

If the file changes on disk while its page is open, open the new text and give its page to the editor as `doc` (`initialDoc` is read only once). Save through the new `write`: every block that stays the same still keeps its own text.

An edited block is written the editor's way, with the same meaning: a heading underlined with `===` becomes `#`, and indented code becomes fenced code. A block beside it is written again only where its own text would now say something else, such as two paragraphs that only a deleted line kept apart. Numbered rows keep the numbers they had, so a new row in the middle gives 1, 2, 2, 3, which reads as 1 to 4.

What a page has no block for, such as raw HTML, math or front matter, shows as its source and is written back as it was.

To make a file from a page that didn't come from one, use `writeMarkdown`. `fromMarkdown` reads a file only once, with nothing kept for a save:

```ts
import { fromMarkdown, writeMarkdown } from '@parasolui/editor/markdown'

const page = fromMarkdown(file, schema)
const text = writeMarkdown(page)
```

`writeMarkdown` writes the whole page the editor's way. Give it `{ format: markdownFormat(file) }` to keep a file's line endings and last lines.

Before the first `writeMarkdown` over a file your app didn't write, check what it would change:

```ts
import { markdownChanges } from '@parasolui/editor/markdown'

const { changes, lost } = await markdownChanges(file, schema)
```

`changes` lists each run of lines that would be written another way. `lost` lists the words the saved file wouldn't have. If `lost` isn't empty, keep a copy of the file or open it read-only.

`MarkdownSource` edits the Markdown itself. Give each file its own with `{#key id}`, as above. Its `onchange` gets the whole text at every letter. For long files, use `onedit`, which gets only what changed, and make the text when you save:

```svelte
<MarkdownSource value={file} label="Notes, Markdown" onedit={(edits, text) => saveSoon(text)} />
```

`edits` is a list of `{ from, to, insert }`, with positions in the text before the change. Call `text()` when the save runs, not in `onedit`: it gives the text as it is by then, even after the editor has closed.
