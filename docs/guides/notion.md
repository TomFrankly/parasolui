---
title: Edit Notion pages
summary: Load a Notion page's text into the page editor, and send each edit back. For pages that one person edits at a time.
status: ready
---

Notion's API gives a page's text as Markdown with tags of its own, such as `<callout icon="💡">` and `<span color="red">`. `@parasolui/editor/notion` turns that text into a page for `PageEditor`, and turns the edited page back into the smallest change to send.

The kit makes no requests to Notion. Your app loads and saves the page, and holds the token.

## When to use it

Use it for pages that one person is likely to edit at a time, such as your own notes or a draft with one author.

> [!WARNING]
> Don't use it for pages or databases that several people often edit at once. Someone's changes can be overwritten, and they may not notice.

That advice goes for any app that edits Notion through its API or syncs with it both ways, not only this one. Notion's own editor sends each person's changes to everyone else as they type. An app that uses the API doesn't get that:

- **It works from a copy.** The page was read when it was opened, and `openNotionPage` finds out about changes in Notion only when it saves. The longer a page stays open, the older the copy gets.
- **It can't lock a page or name a version.** Notion's API has no way to say "save this only if nobody has changed the page since I read it".
- **The same paragraph can't be shared.** When it changed in both places, your app's version replaces Notion's.

`openNotionPage` lowers the risk but doesn't remove it. It sends only the blocks that changed, and joins both sides when Notion refuses a change. These risks are left:

- **Replaced text is easy to miss.** `onconflict` gets the text a save replaced in Notion, and does nothing unless you pass a function. Pass one that shows the text or stores it.
- **An empty page has no protection at the moment of saving.** Text added in Notion between the last check and the save is overwritten.
- **Your own save code can lose more.** If you call `changeFor` without the steps in `openNotionPage`, a save can delete blocks that were added in Notion.
- **It hasn't been tested with many people on one page.** The kit's tests use a stand-in for Notion's API.

This module edits only a page's text. If your app also writes database properties, the same advice applies: Notion keeps the last value it was sent.

Try your app on a copy of a page before you use it on one that matters. If a save goes wrong, the page's version history in Notion can bring back earlier text, for as long as your Notion plan keeps it.

## Before you start

- **A Notion connection** that can read and update content, given access to the pages you want to edit. The [Notion API docs](https://developers.notion.com/) show how to make one.
- **A server that calls Notion.** Anyone who has the connection's token can read and change those pages, so keep it out of the app's build and call Notion from your server.
- **Notion-flavored Markdown.** It's version 2 of Notion's Markdown, `markdown_version` `v2` in a request. The older `v1` isn't supported.

## Load and save a page

`ask` is your own function, which sends a request through your server to Notion's API:

::file[packages/editor/src/guide/notion-page.ts#page]

Then give the page to the editor:

```svelte
<script lang="ts">
	import { untrack } from 'svelte'
	import { PageEditor } from '@parasolui/editor'
	import type { NotionBlock } from '@parasolui/editor/notion'
	import type { openNotionPage } from './notion-page'

	let { page }: { page: Awaited<ReturnType<typeof openNotionPage>> } = $props()

	let doc = $state.raw(untrack(() => page.doc))

	async function save(edited: unknown) {
		doc = (await page.save(edited as NotionBlock | null)) ?? doc
	}
</script>

<PageEditor {doc} readOnly={page.readOnly} onchange={save} />
```

The page can change in Notion while it's open in your app (see [When to use it](#when-to-use-it)). Then `save` gives the page with both sides' changes, and the editor takes it in around the caret. Where the same text changed in both places, your app's version is kept and `onconflict` gets Notion's, so you can show it.

When a save fails, `save` rejects. Tell the person, and keep what they typed until a later save works.

If your editor has [extensions](rich-text-page.md) with blocks of their own, use its schema in place of `schema`.

## What each function does

| Function                    | What it gives                                                                                             |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| `readNotion(markdown)`      | `doc`, the page for the editor, and `pieces`, Notion's own text for each block                            |
| `writeNotion(page, pieces)` | The page as pieces again. A block that didn't change keeps Notion's text for it, and the rest are written |
| `changeFor(before, after)`  | The body for `PATCH /v1/pages/{id}/markdown`, or `null` when nothing changed                              |
| `answered(sent, markdown)`  | The pieces for the next save, from Notion's answer to this one                                            |
| `holds(markdown)`           | The subpages and databases in the text                                                                    |
| `keptOf(type, notion)`      | The name and address of a block the editor doesn't have                                                   |

A save replaces only the blocks that changed. The others stay the same blocks in Notion, so their comments and the links to them stay too. When the changed text appears more than once on the page, the change includes the blocks around it until Notion can tell which one is meant.

For a page with no text yet, `changeFor` gives a `replace_content` change instead. Notion refuses an `update_content` change when the text to replace isn't there, but `replace_content` overwrites whatever is on the page. Before you send one, read the page again and check that it's still empty, as `openNotionPage` does.

## Blocks the editor doesn't have

Subpages, databases, synced blocks, equations, tabs, files and bookmarks show as unsupported blocks. People can move or delete them, but not edit them, and they're saved exactly as Notion wrote them. In a line of text, the same goes for mentions, dates, inline equations and custom emoji.

To draw one yourself, add an [extension](rich-text-page.md) with a block of that name: `notion_pdf` for a PDF, `notion_bookmark` for a bookmark. `keptOf` reads its name and address. Sound comes as an `audio` block with `src` and `name`.

Footnotes stay as text, since Notion has none. If your editor has `footnotes` on, pass `{ footnotes: true }` to both `readNotion` and `answered`.

## What an edit can change

A block nobody edits is never touched. Editing one can change these things about it:

- Spaces at the end of a block aren't sent.
- A web address typed as text becomes a link in Notion.
- Notion makes some callouts and tables again when their text changes, so a comment on the whole block can be lost. Comments on words stay, if those words are in the block once.
- Merged table cells become separate cells, since Notion has none.
- The kit's own blocks that Notion doesn't have, such as a database view, are written as their text.

## Pictures and files

Notion's addresses for uploaded files stop working after a short time. Load the page again to get new ones, and don't store them.

A picture added in the editor has to be in Notion before the save. Upload it with Notion's [file upload API](https://developers.notion.com/guides/data-apis/working-with-files-and-media), or give it a public address.

## In a Notion custom block

The editor and this module also run inside a [Notion custom block](https://developers.notion.com/custom-blocks). Notion limits what a block can load, so check these early:

- The block has to declare every site it connects to or shows in a frame, and a workspace admin may have to approve them before it opens.
- Web workers and the browser's PDF viewer don't work there.
- Links to other sites open only if the block has declared them, and Notion asks the person first.
