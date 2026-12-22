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

Your uploader gets each file as it was dropped, with the type its name claims. Pass it through `cleanFile` from `@parasolui/uploads`, which reads the real type, takes the scripts out of an SVG and the location out of a photo, and gives the file a safe name:

```ts
import { cleanFile } from '@parasolui/uploads'

const upload = async (file: File) => {
	const clean = await cleanFile(file, file.name, { kinds: ['image', 'svg', 'video'] })
	if (!(clean instanceof File)) throw new Error(clean.message)
	return store(clean)
}
```

The message of an error you throw is shown to the person. Check the file again on your server, since anyone can call it without your app, and send stored files with the headers `headersFor` gives, from a host other than your app's.

## Files that finish late

A picture or a file keeps its place while it uploads, even if someone moves or deletes the block it was next to. If the page closes first, the file is stored but has no page to go on. The editor calls `services.uploads.unplaced(file, src)`, so you can offer it to the person or delete it.

## Keep pages as Markdown files

Read a file with `fromMarkdown`, and write it with `writeMarkdown` and the file's own format, so its line endings and last lines stay as they were:

```ts
import { fromMarkdown, markdownFormat, writeMarkdown } from '@parasolui/editor/markdown'
import { schema } from '@parasolui/editor/schema'

const page = fromMarkdown(file, schema)
const format = markdownFormat(file)
const saved = writeMarkdown(page, { format })
```

What a page has no block for, such as raw HTML, math or front matter, shows as its source and is written back as it was. Some Markdown is still written another way, with the same meaning: a heading underlined with `===` becomes `#`, and indented code becomes fenced code.

Before the first save of a file your app didn't write, check what a save would change:

```ts
import { markdownChanges } from '@parasolui/editor/markdown'

const { changes, lost } = await markdownChanges(file, schema)
```

`changes` lists each run of lines that would be written another way. `lost` lists the words the saved file wouldn't have. If `lost` isn't empty, keep a copy of the file or open it read-only.

`MarkdownSource` edits the Markdown itself. Give each file its own with `{#key id}`, as above.
