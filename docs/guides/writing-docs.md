---
title: Write a docs page
summary: Where a page lives, its front matter, and every block a page can show.
status: ready
---

Each page is a Markdown file in `docs/`, listed in `docs/nav.json`. The docs site draws it with the kit's own parts: code in a `CodeBlock`, tables in a `ContentTable`, and callouts and toggles as the page editor draws them. On the dev server (`npm run dev -w docs`), **Edit** opens the page in the kit's `PageEditor`, and a save writes the file back.

## Front matter

Every page starts with its title, a one-line summary and its status. Only `ready` pages are built; the dev server shows drafts and stubs too.

```yaml
---
title: Write a docs page
summary: Where a page lives, its front matter, and every block a page can show.
status: ready
parts: [CodeBlock, ContentTable]
---
```

## Put it in the nav

Add the page's id (its path in `docs/`, without `.md`) to a section in `docs/nav.json`. A group folds a few pages under one row:

```json
{ "group": "Example apps", "pages": ["guides/database-app", "guides/rich-text-page"] }
```

## Callouts

Write a callout as a quote whose first line names its kind. There are five, with GitHub's names and colors.

> [!NOTE]
> Something worth knowing, even when skimming.

> [!TIP]
> A better or faster way to do it.

> [!IMPORTANT]
> Something people need to know to succeed.

> [!WARNING]
> Something that needs attention right away.

> [!CAUTION]
> What could go wrong if they do this.

## Toggles

A toggle hides its content until it's opened. Write it as HTML's `<details>`.

<details>
<summary>What does a toggle look like in Markdown?</summary>

A `<details>` element with a `<summary>` line, then the content, then `</details>`. The page editor reads and writes it the same way.

</details>

## Tables

| Block   | Kit part     | Copy                      |
| ------- | ------------ | ------------------------- |
| Code    | CodeBlock    | Copy, Wrap and Collapse   |
| Table   | ContentTable | Copy as Markdown          |
| Picture | ActionBar    | Copy image and Open large |

## Code from a file

Show code from the repo with `::file[path#region]`, not a pasted copy, so it can't drift from the file. Mark the region in the file with `// #region name` and `// #endregion`. A short command, like the one below, can be a code block.

```bash
npm run dev -w docs
```

## Pictures

Paste or drop a picture while editing; it's saved beside the page in `docs/images/`. Click a picture to open it large, or point at it for its action bar.

Take a screenshot at 2×, so it's sharp on a Retina screen, and name it `@2x`: the page shows it at half its pixels.

```bash
npm run shot -w docs -- "http://localhost:5359/catalog/#/part/part:desktopshell" docs/images/guides/writing-docs/catalog@2x.png
```

![The catalog, open on DesktopShell](../images/guides/writing-docs/catalog@2x.png "The catalog, open on DesktopShell")

## Copy and links

Click any inline code, such as `npm run check:docs`, to copy it. Point at a heading for its link button, which copies the section's address. **Copy page** at the top copies the whole page as Markdown, and its menu opens the page in ChatGPT, Claude, Gemini or Perplexity.
