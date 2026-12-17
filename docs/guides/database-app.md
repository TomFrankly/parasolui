---
title: Build a database app
summary: A table, board, gallery, list or calendar over one data source, and what to save so a reload keeps it.
parts: [ViewHost]
status: ready
---

A database app is a data source shown by `ViewHost` in saved views. The kit draws every view and handles every edit, but it doesn't decide where your data lives. This page lists each kind of state a database app has and which part saves it, then shows how to save it all to SQLite in an Electron app.

## The parts

- **A data source** holds the rows, the properties (fields) and each row's page. `MemorySource` keeps everything in memory. `QuerySource` asks your database for one window of rows at a time, for data too big to hold.
- **`ViewHost`** draws one view of the source (a table, board, gallery, list or calendar) with its toolbar, tabs, filters, sorts and groups. A row opens as a page, in a side peek or full page.
- **`persistedViews`** keeps the views: the ones you ship, plus any the person adds or changes.

## What to save, and who saves it

Edits change the source or the views, and nothing reaches a disk until you connect a store. The table lists every kind of state.

| State                                                                                         | Where it lives        | Saved by                                                                              |
| --------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------- |
| Rows and their values                                                                         | The source            | `persistSource` for a `MemorySource`; the transport's `write` for a `QuerySource`     |
| Properties: added, renamed, their options, a page cover's height and Lock aspect ratio        | The source's `fields` | `persistSource`; the transport's `saveField` for a `QuerySource`                      |
| Pages (each row's body)                                                                       | The source's bodies   | `persistSource`; the transport's `saveBody` for a `QuerySource`                       |
| Covers and pictures, with their framing                                                       | A row's value         | As rows; uploads go through the transport's `putImage` for a `QuerySource`            |
| Views: layout, filters, sorts, groups, which properties show and in what order, column widths | Each `ViewConfig`     | `persistedViews`, in localStorage, or your own store with `{ store: { load, save } }` |
| The view that's open                                                                          | `persistedViews`      | `persistedViews`                                                                      |
| The sidebar's width and a dock pane's size                                                    | The shell's parts     | The parts themselves, in localStorage under their `id` (`DesktopShell`'s `remember`)  |
| The app's own settings (a theme, a toggle)                                                    | Your code             | `persisted()` from `@parasolui/ui/persisted`, or your own store                       |
| A typed search                                                                                | The view on screen    | Nothing: a view always opens with no search                                           |

A part with no store keeps its state until a reload, so check every row of this table before shipping.

## Saving a source in this browser

`persistSource` wraps a `MemorySource` and saves every change: rows, properties and pages. The source starts from your seed, and whatever was saved replaces it. The Tasks demo keeps its data this way, with a Reset data setting that puts the seed back:

::file[apps/site/src/demos/tasks/store.svelte.ts#persist]

## An Electron app with SQLite

localStorage holds about 5 MB and belongs to one browser profile. A desktop app keeps its data in a file instead. The renderer can't open files, so the main process opens the database and the renderer reaches it over IPC.

In the main process, keep each source and the views as JSON under a key (one table is enough to start):

```js
const db = new Database(join(app.getPath('userData'), 'app.db'))
db.exec('create table if not exists kept (key text primary key, json text)')
ipcMain.handle('kept:load', (_, key) => JSON.parse(db.prepare('select json from kept where key = ?').pluck().get(key) ?? 'null'))
ipcMain.handle('kept:save', (_, key, value) => void db.prepare('insert or replace into kept values (?, ?)').run(key, JSON.stringify(value)))
```

In the preload script, expose the two calls:

```js
contextBridge.exposeInMainWorld('kept', {
	load: (key) => ipcRenderer.invoke('kept:load', key),
	save: (key, value) => ipcRenderer.invoke('kept:save', key, value),
})
```

In the renderer, hand both stores to the kit. `persistSource` and `persistedViews` take the same calls:

```ts
const { source, ready } = persistSource(new MemorySource(FIELDS, []), { key: 'tasks', store: window.kept })
const views = persistedViews('tasks:views', () => source.fields, starters, {
	store: { load: () => window.kept.load('tasks:views'), save: (all) => window.kept.save('tasks:views', all) },
})
await ready
```

The source shows the seed until `ready`. Saves wait for a quiet moment (`saveAfter`, 300 ms), so typing in a page doesn't send every key over IPC.

Pass `<DesktopShell remember>` (the default outside an embedded shell) and the sidebar and dock panes keep their sizes in the window's localStorage, which Electron keeps on disk for the app.

### Rows in their own table

Saving the whole source as one JSON value is fine for thousands of rows. For more, or for data other code reads, keep rows in a table and use a `QuerySource`: its transport runs each query in SQLite and gets each kind of save as its own call:

- `query` and `records` read windows of rows and single rows.
- `write` saves edited values.
- `saveBody` saves a page.
- `saveField` saves a property's settings, such as a cover's height.
- `putImage` stores an uploaded picture (in a folder under `userData`, say) and returns the value the row keeps.

A transport without `saveField` or `putImage` leaves those changes in memory, and the page offers no cover height choices.
