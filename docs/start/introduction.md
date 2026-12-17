---
title: Introduction
summary: What Parasol UI is, what's in it, and why your app keeps its own copy of the kit.
code: [README.md, packages/ui/COMPONENTS.md]
status: ready
---

Parasol UI is a kit for desktop-style web apps on Svelte 5. It has the parts an app like Notion, Linear or a mail client is made of: a window with a sidebar, docked panes and a command palette, lists and data views, a page editor, menus, themes, and the design rules that keep them consistent, with a checker that enforces the rules in your code.

::example[part:button]

> [!NOTE]
> Parasol UI is early. The packages are 0.x and their APIs will change.

## What's in it

| Package              | What it is                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `@parasolui/tokens`  | Design tokens and every theme, with the generator that writes them as CSS and TypeScript.                                  |
| `@parasolui/ui`      | The components (on Bits UI), the desktop shell, actions, theme, toasts and icons.                                          |
| `@parasolui/views`   | Data views over one source: table, list, gallery, board and calendar, with filters, sorts, groups and a page for each row. |
| `@parasolui/editor`  | A page of rich text on ProseMirror: blocks, lists, media, a format bar and a `/` menu.                                     |
| `@parasolui/formula` | A formula language and its editor.                                                                                         |
| `@parasolui/tree`    | A tree of pages and folders, with a trash.                                                                                 |
| `@parasolui/markup`  | Markup mode for a dev build: change words in place and pin notes for an agent.                                             |
| `@parasolui/checks`  | `parasol-check`, the design rules a script can check, run over any repo.                                                   |

[All components](../../packages/ui/COMPONENTS.md) lists every part the kit exports and what to use it for.

## Your app keeps its own copy

You use the kit by copying it, the way you'd use shadcn's components. Your app lives in a repo of its own, with the kit's packages copied into a `parasol` folder and the kit commit they came from written beside them. The packages aren't on npm. That has two effects:

- When a part doesn't do what your app needs, you change it in `parasol/` and your app has the change at once.
- You take a newer kit, and updates to the libraries under it, when you choose.

[Quick start](quick-start.md) copies the starter app and makes it yours.

## Where to look things up

- These docs explain how the parts fit into an app, one task at a time.
- The catalog (`npm run dev` in a clone of the kit) shows every component, rule, theme and token, each with a live example.
- `npm run catalog -- find <words>` searches the catalog from a terminal in the kit's clone, which is how an agent finds the right part.
