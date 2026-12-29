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

| State                                                                                         | Where it lives        | Saved by                                                                                                                                  |
| --------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Rows and their values                                                                         | The source            | `persistSource` for a `MemorySource`; the transport's `write` for a `QuerySource`                                                         |
| Properties: added, renamed, their options, a page cover's height and Lock aspect ratio        | The source's `fields` | `persistSource`, or [its settings alone](#saving-property-settings-in-your-own-database); the transport's `saveField` for a `QuerySource` |
| Pages (each row's body)                                                                       | The source's bodies   | `persistSource`; the transport's `saveBody` for a `QuerySource`                                                                           |
| Covers and pictures, with their framing                                                       | A row's value         | As rows; uploads go through the transport's `putImage` for a `QuerySource`                                                                |
| Views: layout, filters, sorts, groups, which properties show and in what order, column widths | Each `ViewConfig`     | `persistedViews`, in localStorage, or your own store with `{ store: { load, save } }`                                                     |
| The view that's open                                                                          | `persistedViews`      | `persistedViews`                                                                                                                          |
| The sidebar's width and whether it's collapsed, a list pane's width, a dock pane's size       | The shell's parts     | The parts themselves, in localStorage under their `id` (`DesktopShell`'s `remember`)                                                      |
| The app's own settings (a theme, a toggle)                                                    | Your code             | `persisted()` from `@parasolui/ui/persisted`, or your own store                                                                           |
| Something small per thing opened: a scroll place per page                                     | Your code             | `persistedMap()` from `@parasolui/ui/persisted`, which saves each by itself and keeps the last 1,000                                      |
| A typed search                                                                                | The view on screen    | Nothing: a view always opens with no search                                                                                               |

A part with no store keeps its state until a reload, so check every row of this table before shipping.

### When the tab closes

A save that goes through a worker, to another process or over the network is a message, and a tab that closes takes the messages it just sent with it. Without help, the words typed in the last half second are lost. The kit keeps them: as the page closes, reloads or is hidden, whatever the store hasn't confirmed also goes to localStorage, and the next visit saves it.

| How you save                          | What to do                                             |
| ------------------------------------- | ------------------------------------------------------ |
| `persistSource` with a `store`        | Nothing: wait for `ready` before you draw, as always   |
| Tables of your own                    | Save with [`saveQueue`](#notes-in-a-table-of-your-own) |
| `QuerySource`, database on the device | Pass [`keepUnsaved`](#rows-in-their-own-table)         |
| `persistedViews`                      | Nothing                                                |

- What was kept never replaces something newer. If another tab or device changed the same value or row since, that stays, and what was kept becomes [a copy](#when-something-couldnt-be-saved) the person can get back.
- localStorage holds about 5 MB. If the changes don't fit, the smaller ones are kept, and the browser asks before the tab closes, which gives the save time to finish. Save uploads as soon as they're added, and keep a link to them in the page rather than the file itself.
- A `QuerySource` without `keepUnsaved` keeps nothing, so the browser asks before the tab closes while something isn't saved.
- If several people sign in on one browser, put the person's id in the key, and `await` the source's or the queue's `clear()` when someone signs out. It also removes what other tabs left, and waits for a save on its way. Do the same for keys to outside services: `saveSourceKey(id, '')` removes one.

### Two tabs, or two devices

Someone will have your app open twice. Each part saves only what changed and puts it into what's there now:

| How you save                    | Two tabs in one browser                | Two devices                                                                       |
| ------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------- |
| `persistSource` in localStorage | Merged, and each tab shows the other's | Doesn't apply                                                                     |
| `persistSource` with a `store`  | Merged, and each tab shows the other's | Merged, unless both save within the same moment; see `saveOver` and `saveChanges` |
| `persistedViews`                | Merged                                 | Merged, unless both save within the same moment; see its store's `saveChanges`    |
| `persisted`                     | Merged; `sync: true` also shows it     | Doesn't apply                                                                     |
| `persistedMap`                  | Each entry by itself, the last one set | Doesn't apply                                                                     |
| `QuerySource`, `saveQueue`      | Each value or row is saved by itself   | The same; tell `QuerySource` what changed with `applyChanges` and `refreshBodies` |

- Changes to different values, or to different blocks of a page, are all kept. When two people changed the same block, the one on screen stays and the other becomes a copy.
- `load` and `save` replace the whole source, so two devices that save at the same instant can still lose a change: neither has seen the other's. If your store is on a server, give it `saveChanges(key, changes)` too. It gets each changed row, page or property by itself, and your server applies them one by one. A page, and the list of rows, of properties or of the trash, still replace what's there, so with `version` it can also answer `null` when `save.over`, the version the changes were made over, isn't the last any more: nothing is saved then, and it's called again once what others saved is merged in. [`rowStore`](#save-only-the-rows-that-changed) does all of this.
- A store that keeps the whole source as one value can refuse a save made over an old one. Give it `version(key)`, which names what's there now, and `saveOver(key, saved, version)`, which saves only while that's still the version, and answers with the new one or `null`. A refused save is merged with what's there and sent again. The check and the write must be one step (`update … where version = ?`, or a request with `If-Match`). If yours can't do that, leave both out. A store with `saveChanges` and `version` should have `saveOver` too: `save` doesn't say which version it made, so without `saveOver` everything is loaded again before the first changes that follow it.
- When your server tells the app that the views changed on another device, call `views.refresh()`. It asks the store again and joins the answer with what isn't saved here yet.
- `persistSource` needs every page in the source, because a page that isn't there counts as deleted. A source that reads its pages when they open (it has `loadBody` or `bodyLoaded`) throws. To read them that way, [give the store `loadBody`](#read-pages-when-theyre-opened), or use a `QuerySource`.
- A server can also check: keep a version with each page, and refuse a save made from an older one.

### When something couldn't be saved

Put `SaveNotice` at the top of the app. It shows nothing while all is well:

```svelte
<SaveNotice of={[tasks, views]} />
```

It says when changes aren't saved yet and why, when saved data can't be opened, and when work was kept as a copy: the row it was written in is gone, someone else changed the same block, or the store refused it. Each copy has **Copy** and **Discard**, and stays in the browser until it's discarded.

If the browser has no room for a copy, `SaveNotice` shows that one first and asks the person to copy it. Closing the tab asks first too, until there's room and the copy is stored.

To write your own message, read the same things: `error`, `unreadable`, `raw` and `copies`. `onError` is called when saving starts to fail.

A save that fails is tried again until it works. If your store or server refuses a change for good (it's too long, or the person may not edit it), throw `SaveRefused` from `@parasolui/ui/unsaved` in place of an ordinary error:

```ts
if (res.status === 403 || res.status === 422) throw new SaveRefused('You can’t change this one.')
if (!res.ok) throw new Error(`The server said ${res.status}`)
```

A refused value goes back to what it was, with what was typed kept as a copy. After any other error it stays on screen and is sent again.

Changes made close together are saved together. When your server refuses them, `QuerySource` and `saveQueue` send them again in smaller parts until they find the ones it won't take, and only those are taken back. So a refused save must save none of what came with it.

A `persistSource` with a `store` saves the whole source, so there's no single change to take back: it treats `SaveRefused` as any other error, says so, and keeps trying.

## Use your app's own words

The menus say "row" and "property", which reads oddly in an app about notes or recipes. Pass `nouns` to `ViewHost` with one and many of each, in lowercase:

```svelte
<ViewHost {source} {view} nouns={{ row: ['note', 'notes'], property: ['detail', 'details'] }} />
```

The view then says "Add note", "Hide 2 notes" and "Edit detail". Leave out either one to keep the kit's word for it.

## Show overdue dates in red

Turn on **Highlight overdue** in a date property's settings, or set `highlightOverdue` on its field:

```ts
{ id: 'due', name: 'Due', type: 'date', highlightOverdue: true }
```

A date turns red once its day has passed, or its time when it has one. An item that's done never shows as overdue: the view reads the first select property with a group that counts as checked. To use another property, name it, such as `highlightOverdue: { done: 'paid' }`.

## An empty view

Draw your own message for a source with no rows in `ViewHost`'s `empty` snippet. It shows above **Add row**, so don't draw another over the view:

```svelte
<ViewHost {source} {view}>
	{#snippet empty()}<EmptyState title="No notes yet" />{/snippet}
</ViewHost>
```

You don't need one for a search or filter with no matches. The view says so itself, with a button to clear it.

## Saving a source in this browser

`persistSource` wraps a `MemorySource` and saves every change: rows, properties and pages. The source starts from your seed, and whatever was saved replaces it. The Tasks demo keeps its data this way, with a Reset data setting that puts the seed back:

::file[apps/site/src/demos/tasks/store.svelte.ts#persist]

A change that can't be saved (the browser's storage is full, or turned off) stays on the page and is gone after a reload, so say so, with [`SaveNotice`](#when-something-couldnt-be-saved) or a message of your own. `persistSource` calls `onError` when saving starts to fail, and again if it fails after working once more. The demo shows a toast that stays until it's closed:

::file[apps/site/src/demos/shared/save-error.ts#save-error]

### When a new version changes what's saved

`persistSource` takes a `version`, 1 unless you give it. Raise it when a new version of your app needs the saved data in another shape (a property with a new id, two properties made one), and pass `migrate(saved, from)`, which returns the data in the new shape. Without `migrate`, or if it throws, the old data isn't opened and nothing is saved over it: the source shows your seed, `error` is set, and [`SaveNotice`](#when-saved-data-cant-be-read) tells the person. Adding a property doesn't need a new version.

Try the new version on a copy of real saved data before you ship it.

### Data a browser can delete

A browser may delete a site's data when the device runs low on space, and Safari does after seven days of use without a visit. Ask it not to, once the person has made something worth keeping:

```ts
const kept = await navigator.storage?.persist?.()
```

It answers `false` when the browser says no, and it doesn't stop someone clearing their browsing data. Give people a way to export everything to a file, too.

## Saving property settings in your own database

If your rows are in tables of your own, you still need somewhere for the settings people change on the properties: a page cover's height, an option's color, a number's format, a property's name. `persistSource` saves just those with `only: 'settings'`, and restores them over the properties your app ships.

Your source gets each change through `updateField`. If you handle some of them yourself, pass the rest on with `super.updateField`, or the change is lost and the control goes back to where it was. In development, the console tells you when that happens. Here, folders are rows in the app's own table:

::file[packages/views/src/guide/notes.svelte.ts#source]

Open the source with your store, and wait for `ready` before you draw the app, so covers don't jump to their saved height:

::file[packages/views/src/guide/notes.svelte.ts#settings]

The store gets one small JSON value after each change, undo and redo included:

- Only the settings that differ from your app's are saved. A new version of your app can change the others, and new options are added after the saved ones.
- If you remove a property, its saved settings stay in the store unused, and apply again if you bring it back.
- Rows and pages aren't saved here, and neither are properties people add or delete. Save those in your own tables.

### Settings a source gets when its properties are fixed

With `can.editFields` set to `false`, the views don't offer to edit properties or make new options, but the page cover still offers its height: **Cover height for all pages**, **Lock aspect ratio**, **Collapse cover** and dragging the bottom edge. Each one calls `updateField` with `coverHeight`. It's the only setting a source with fixed properties gets.

Save it as above. If you don't want to, set `can.coverHeight` to `false` and the page leaves those controls out. A `coverHeight` you give the property yourself still applies.

To let people add a tag by typing its name while everything else about the property stays fixed, set `can.addOptions` to `true` as well. A name they paste or import is added too.

### A SQLite store in the browser

SQLite runs in the browser as WebAssembly (`@sqlite.org/sqlite-wasm`) and keeps its file in the origin private file system, a private folder the browser gives your site. It has to run in a worker, which is also where your own tables go. Install version 3.54.1-build1 or newer:

```js
// db.worker.js
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

/** Waits for a page that's reloading to let go of the database, and gives up when another tab has it. */
const mine = () =>
	new Promise((resolve, reject) => {
		const held = () => (resolve(), new Promise(() => {})) // Never settles, so this tab keeps it until it closes.
		navigator.locks.request('app.db', { signal: AbortSignal.timeout(3000) }, held).catch(() => reject(new Error('The app is open in another tab.')))
	})

const opened = (async () => {
	await mine()
	const sqlite3 = await sqlite3InitModule()
	const pool = await sqlite3.installOpfsSAHPoolVfs({ preserveOnInitFailure: true })
	const db = new pool.OpfsSAHPoolDb('/app.db')
	db.exec('create table if not exists kept (key text primary key, json text)')
	return db
})()

onmessage = async ({ data: { id, key, value } }) => {
	try {
		const db = await opened
		if (value) db.exec('insert or replace into kept values (?, ?)', { bind: [key, JSON.stringify(value)] })
		postMessage({ id, value: value ? null : JSON.parse(db.selectValue('select json from kept where key = ?', [key]) ?? 'null') })
	} catch (error) {
		postMessage({ id, error: String(error) })
	}
}
```

Keep `preserveOnInitFailure: true`. Without it, SQLite deletes the database when it can't open it, even if the cause was only a file that was busy for a moment. Versions before 3.54 don't have the option: they try to delete too, and don't always succeed.

On the page, the store asks the worker:

```js
const worker = new Worker(new URL('./db.worker.js', import.meta.url), { type: 'module' })
const asked = new Map()
let last = 0
worker.onmessage = ({ data: { id, value, error } }) => {
	const { resolve, reject } = asked.get(id)
	asked.delete(id)
	if (error) reject(new Error(error))
	else resolve(value)
}
let broken = null
worker.onerror = () => {
	broken = new Error('The database didn’t start.')
	for (const { reject } of asked.values()) reject(broken)
	asked.clear()
}
const ask = (key, value) =>
	new Promise((resolve, reject) => {
		if (broken) return reject(broken)
		asked.set(++last, { resolve, reject })
		worker.postMessage({ id: last, key, value })
	})

export const kept = { load: (key) => ask(key), save: (key, value) => ask(key, value) }
```

Vite's dev server can't find the package's WebAssembly file once it has bundled the package, so leave the package out in `vite.config.ts`:

```js
optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] }
```

Then `openNotes(rows, folders, kept)` opens the notes with their settings, or throws if they can't be read. Catch that, and show the error with a way to try again in place of the app:

```js
try {
	const source = await openNotes(rows, folders, kept)
	// Draw the app with `source`.
} catch (error) {
	// Draw the error's message and a Reload button.
}
```

SQLite opened this way works in one tab at a time, so a second tab gets "The app is open in another tab."

### Notes in a table of your own

An app whose notes are rows in its own table saves each change itself. `saveQueue` does the timing: it collects changes, saves them 300 ms after the last one, sends one save at a time, tries a failed save again, and keeps [what a closing tab couldn't save](#when-the-tab-closes).

::file[packages/views/src/guide/own-tables.svelte.ts#queue]

Keep a time with each row, so a change left by an earlier visit goes in only where it's newer than the row. A deleted note keeps its row with no `json`, or an old change could bring it back:

::file[packages/views/src/guide/own-tables.svelte.ts#sql]

In the worker, a save is one transaction, and the answer goes back once it's done:

```js
db.transaction(() => {
	for (const { id, value, at } of changes) {
		db.exec(left ? SAVE_LEFT : SAVE, { bind: [id, value && JSON.stringify(value), at] })
	}
})
```

- `queue.unsaved` and `queue.error` are reactive: show them as Saving and Couldn't save, or give the queue to [`SaveNotice`](#when-something-couldnt-be-saved).
- `await flush()` before an export, or before a reload into a new version.
- Read the rows only after `ready`. Read them before, and the page opens with the old text.

### When saved data can't be read

A database that won't open looks the same as an empty one if you only draw the source: it still has your seed. `persistSource` never writes over data it can't use. It saves nothing, sets `error`, and says why in `unreadable`:

| `unreadable` | What happened                                                          |
| ------------ | ---------------------------------------------------------------------- |
| `store`      | `load` rejected                                                        |
| `damaged`    | It isn't JSON, or isn't a saved source                                 |
| `newer`      | A newer version of your app saved it (a tab still open on the old one) |
| `older`      | An older version saved it, and there's no `migrate`                    |
| `migrate`    | `migrate` threw                                                        |

- Check `error` after `ready`, as `openNotes` does, and show it instead of the app, or show `SaveNotice` above it.
- `startAgain()` saves what's on screen in its place, once the old data is kept as a copy. `raw` is that data, for a download.
- Return `null` from `load` when nothing has been saved yet. Reject only when the data couldn't be read.
- When you raise `version`, pass `migrate(saved, from)`, which returns the data in the new shape. It isn't called with data of a newer version. Return `null` from it only to drop the old data for good.

`persistedViews` follows the same rule for its `store`: while `load` rejects it sends nothing, so your starter views never replace the ones it couldn't read. A view someone makes meanwhile joins them once they can be read.

In an Electron app, pass the `window.kept` store from the next section instead.

## Export as CSV

Pass `exportCSV` to `ViewHost`, and the toolbar's ⋯ menu gets **Export as CSV**: the rows and properties that show, in order. `importCSV` adds **Import CSV…** beside it.

A spreadsheet runs text that starts with `=`, `+`, `-` or `@` as a formula, so a row someone else wrote could run one on the computer that opens the file. **Safe for spreadsheets**, under Export as CSV, is on each time a view opens. It puts an apostrophe before such text, and before a property's name. Numbers and dates stay as they are, and a phone number that starts with `+` gets the apostrophe. **Import CSV…** takes it off again, so what comes back is exactly what was there.

Turn it off for a file another program reads. In code, it's an option of the export:

```ts
import { exportCSV } from '@parasolui/views/core'

const csv = exportCSV(source, source.rows, ['name', 'price'], { safe: false })
```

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
const tasks = persistSource(new MemorySource(FIELDS, []), { key: 'tasks', store: window.kept })
const views = persistedViews('tasks:views', () => source.fields, starters, {
	store: { load: () => window.kept.load('tasks:views'), save: (all) => window.kept.save('tasks:views', all) },
})
await tasks.ready
if (tasks.error) throw tasks.error // Couldn't be read: show that, not an empty app.
```

Each change to a view sends all of them. Views are small, so that's often fine; a store with `saveChanges(changes)` is sent only what changed, and two devices that change different views in the same moment then both keep theirs. Each change is `{ view }` (put it in its place, or last), `{ remove: id }` or `{ order: ids }`. `save` still fills an empty store.

Draw `tasks.source` with `views`. The source shows the seed until `ready`. Saves wait for a quiet moment (`saveAfter`, 300 ms), so typing in a page doesn't send every key over IPC. If the window closes in that moment, the next visit [saves what was left](#when-the-tab-closes). Before a reload of your own, `await` the `flush()` that `persistSource` also returns: it sends what is still waiting and settles once the store has it, or rejects with the store's error.

Pass `<DesktopShell remember>` (the default outside an embedded shell) and the sidebar and dock panes keep their sizes in the window's localStorage, which Electron keeps on disk for the app.

### Save only the rows that changed

With `kept:save`, one edited value sends and writes the whole source, and the store is asked for all of it before each save. `rowStore` keeps each row and each page under its own key, so a save writes the row that changed, and another window reads only that row. It needs a place that keeps values by key and a transaction around each piece of work. In the main process:

```js
import { rowStore } from '@parasolui/views/row-store'

const db = new Database(join(app.getPath('userData'), 'app.db'))
db.exec('create table if not exists entries (key text primary key, json text) without rowid')
const get = db.prepare('select json from entries where key = ?').pluck()
const list = db.prepare('select key, json from entries where key >= ? and key < ?').raw()
const put = db.prepare('insert or replace into entries values (?, ?)')
const remove = db.prepare('delete from entries where key = ?')

const rows = rowStore({
	async transact(work) {
		db.exec('begin immediate')
		try {
			const done = await work({
				get: (key) => JSON.parse(get.get(key) ?? 'null'),
				list: (prefix) => list.all(prefix, `${prefix}\u{10ffff}`).map(([key, json]) => [key, JSON.parse(json)]),
				put: (key, value) => put.run(key, JSON.stringify(value)),
				delete: (key) => remove.run(key),
			})
			db.exec('commit')
			return done
		} catch (error) {
			if (db.inTransaction) db.exec('rollback')
			throw error
		}
	},
})
for (const name of Object.keys(rows)) ipcMain.handle(`rows:${name}`, (_, ...args) => rows[name](...args))
```

Open a connection for it alone, as here, so nothing else your app writes ends up in its transactions. In the preload script:

```js
const calls = ['load', 'save', 'saveChanges', 'version', 'saveOver', 'loadSince', 'remove']
contextBridge.exposeInMainWorld('rows', Object.fromEntries(calls.map((name) => [name, (...args) => ipcRenderer.invoke(`rows:${name}`, ...args)])))
```

In the renderer, pass `store: window.rows` to `persistSource`. Data already under `kept` doesn't move by itself: when `await window.rows.version('tasks')` is `null`, save the old value there once with `window.rows.save('tasks', old)`, before you call `persistSource`.

### Read pages when they're opened

The pages are often most of the data. `rowStore({ transact, pagesWhenOpened: true })` leaves them out when a source opens, and reads each one when someone opens its row. Add `loadBody` to `calls` in the preload script, and pass the store as before. 5,000 rows with 5,000 pages then open about four times as fast and take a ninth of the memory.

- A row's page in a view waits for its text, and says so with a way to try again when it couldn't be read. An editor of your own has to wait too: draw it once `source.bodyLoaded(id)` is true. What's written before that replaces the page, or is joined to it when another window saves first.
- A page that nobody has opened isn't known, which is not the same as empty. It stays in the store, whatever happens to its row, until the row is deleted from the trash.
- `migrate` gets every page, so the first visit after a new `version` reads them all.
- `clear()` forgets the pages too, so a source that stays on screen after it has only those that were opened.
- If one tab deletes a row from the trash while another changes it, the row comes back with what the other tab has: without its page, if it wasn't opened there.

A store of your own can do the same with `saveChanges`, `version` and `loadBody(key, row)`, which answers with one row's page, or `null` when it has none. `load` then leaves out `bodies`, or any pages in it.

### Rows in their own table

`persistSource` holds every row in memory, which is fine for thousands of them. For more, or for data other code reads, keep rows in a table and use a `QuerySource`: its transport runs each query in SQLite and gets each kind of save as its own call:

- `query` and `records` read windows of rows and single rows.
- `write` saves edited values, one request at a time. If it can't get through, the values stay on screen and are sent again. To refuse them, throw [`SaveRefused`](#when-something-couldnt-be-saved) or answer `false`.
- `saveBody` saves a page, a moment after the last change.
- `saveField` saves a property's settings, such as a cover's height.
- `putImage` stores an uploaded picture (in a folder under `userData`, say) and returns the value the row keeps.

If the database is on the device, pass `keepUnsaved` with a key of your own, and edits a closing window couldn't send go in on the next visit:

```ts
const source = new QuerySource('notes', FIELDS, transport, { keepUnsaved: 'notes' })
```

Before the first save of a page that was read a while ago, the source reads it again and puts the two together. Call `refreshBodies(ids)` when your server says a page changed, and `await source.clear()` when someone signs out.

When `records` rejects for a row's page, the page shows the error with a way to try again in place of the editor, so nobody types over text that wasn't read. So reject when a page couldn't be read, and answer `null` only for a page that's empty.

A transport without `saveField` or `putImage` leaves those changes in memory, and the page offers no cover height choices.
