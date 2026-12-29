---
title: Lay out the app
summary: The layouts the kit builds, each with a picture, its code and a sentence for your prompt, and what each does on a phone.
parts: [DesktopShell, Sidebar, SidebarDrawer, PageHeader, MasterDetail, SidePane, ViewHost, ListPane, BulkActionBar]
status: ready
---

An app on the kit is one `DesktopShell`: a sidebar and a main area. What goes in the main area is up to you. This page shows the layouts as options, so you can pick one and name it in a request to an agent, or build it from the code here.

| Layout                                                | What fills the window                                 | What to write in your prompt                                                                        |
| ----------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [One page](#sidebar-and-one-page)                     | A sidebar and the open page                           | "A sidebar lists the pages, and the open page fills the rest of the window."                        |
| [Three panes](#three-panes)                           | A sidebar, a list and the open item                   | "Three panes: a sidebar, a list, and the open item beside the list as the largest pane."            |
| [Details pane](#three-panes-and-a-details-pane)       | Three panes, and a pane at the right                  | "Three panes, plus a right-hand pane for the item's properties that collapses and expands."         |
| [Data views](#data-views)                             | A table, gallery, board, list or calendar             | "Data views fill the main area. A row opens in a side peek" (or "a center peek", or "a full page"). |
| [Data views beside a page](#data-views-beside-a-page) | Data views as the list, with the open row beside them | "Data views are the list side, and the open row's page is the largest pane beside them."            |

The layouts mix. [Data views beside a page](#data-views-beside-a-page), for example, takes the same details pane as three panes.

The pictures all show the same notes, so you can compare the layouts. Their code is in `apps/docs/src/layouts`, and the snippets below are parts of those files.

## Sidebar and one page

![A sidebar listing notes, with the open note filling the rest of the window](../images/guides/app-layout/one-page@2x.png "A sidebar and one page")

The sidebar lists the pages, and the open one fills the main area.

- **When it suits:** you stay on one page for a while, and the list of pages is short enough for a sidebar. The page gets the most room of any layout here. The trade-off is that a sidebar row holds little more than an icon and a name, so a long list is hard to scan.
- **On a phone:** the page shows first. A menu button in its header opens the sidebar as a drawer.

::file[apps/docs/src/layouts/OnePage.svelte#window]

`nav` and `foot` are snippets, so the sidebar and the phone's drawer show the same rows:

::file[apps/docs/src/layouts/OnePage.svelte#nav]

## Three panes

![A sidebar of folders, a list of notes and the open note, side by side](../images/guides/app-layout/three-panes@2x.png "A sidebar, a list and the open item")

The sidebar picks what the list shows. The list stays on screen beside the open item, which takes the rest of the window. Drag the divider to change the list's width.

- **When it suits:** you move from item to item, and read or write each one at length. The trade-off is width: the list takes about 300 px from the page, and shows one line or two about each item.
- **On a phone:** one pane shows at a time. The sidebar is the first screen, then the list, then the item. Back goes back one step at a time.

`MasterDetail` holds the list and the item. Its `list` is usually a `ListHeader` over a `ListPane`:

::file[apps/docs/src/layouts/ThreePanes.svelte#panes]

::file[apps/docs/src/layouts/ThreePanes.svelte#state]

- `stacked` is true while `MasterDetail` shows one pane at a time, which it does when it's under 640 px wide (`stackBelow`).
- `autoSelect={!stacked}` opens the first item when there's room beside the list, and leaves a phone on the list.
- `open` matters only while stacked: it says whether the item covers the list. In a full-window shell with `stack`, opening the item adds a history entry, so the browser's Back closes it.
- `id` remembers the list's width, as it does for a `Sidebar` and a `SidePane`. To keep the width yourself, bind `size` to your own value instead.

The item's bar needs its own way back to the list on a phone:

::file[apps/docs/src/layouts/ThreePanes.svelte#bar]

The page is a `PageShell` with a title you type in place, and a `PageEditor` (the block editor, with its `/` menu) under it:

::file[apps/docs/src/layouts/NotePage.svelte#page]

For an item that's read more than written, use `DetailPanel` instead. It has a title, Back, previous and next, and actions built in.

## Three panes and a details pane

![The three panes, with a narrow pane of the note's properties at the right](../images/guides/app-layout/details-pane@2x.png "Three panes, with the details pane open")

A fourth pane at the right holds facts about the open item: its properties, an outline, comments. A button in the item's bar collapses and expands it.

- **When it suits:** you check or change an item's properties while you read it, and want them out of the way the rest of the time. The trade-off is width again. With all four panes open in a 1280 px window, the page has about 490 px.
- **On a phone:** the pane starts shut. Its button opens it over the page, and Close, Escape or a tap outside shuts it.

Put a `SidePane` beside the page, inside the item's side of `MasterDetail`:

::file[apps/docs/src/layouts/DetailsPane.svelte#detail]

::file[apps/docs/src/layouts/DetailsPane.svelte#bar]

- `id` remembers the pane's width and whether it was open. For that, start `details` with no value (`$state<boolean>()`), or the value you give wins.
- `room` is the width the page keeps. When the window gets too narrow for both, the pane shuts, and it opens again when there's room.
- Opened with no room beside the page, the pane floats over it. `floating` is true then, so the pane can show a Close button of its own.
- `data-parasol-pane-toggle` marks the button that opens the pane, so pressing it doesn't count as a click outside.

## Data views

![A table of notes with one note open in a pane at the right](../images/guides/app-layout/views-side-peek@2x.png "A table, with a row open in a side peek")

`ViewHost` fills the main area with saved views of the same rows: a table, board, gallery, list or calendar, each with its own filters and sorts. A row opens as a page with its properties and its text.

- **When it suits:** you scan, compare, sort or edit many rows, and open one now and then. The trade-off is that the page comes second: in a side peek it's narrow, and in the other two it covers the view.
- **On a phone:** the view fills the screen. A row's page slides over it in place of a side peek, with Back at the top. A center peek stays a dialog, as wide as the screen.

::file[apps/docs/src/layouts/Views.svelte#host]

### How a row opens

Each view has its own setting for it:

| Open pages in | `openIn` | What happens                                                           |
| ------------- | -------- | ---------------------------------------------------------------------- |
| Side peek     | `side`   | The page opens in a pane at the right of the view. This is the default |
| Center peek   | `center` | The page opens in a dialog over the view                               |
| Full page     | `page`   | The page takes the view's place, with a button to go back              |

![A note open in a dialog over a gallery](../images/guides/app-layout/views-center-peek@2x.png "A center peek")

![A note filling the main area in place of the list it was opened from](../images/guides/app-layout/views-full-page@2x.png "A full page")

The person changes it in the view's **Settings → Layout → Open pages in**. The app sets where a view starts with `openIn`:

::file[apps/docs/src/layouts/Views.svelte#views]

An open page also has a button that switches between the peek and a full page.

### The side peek's width

Drag the side peek's edge to resize it. The app sets the limits with `pageWidth`, in pixels: it starts at 420, and goes from 320 to 720, unless you say otherwise. The snippet above starts it at 520 and lets it reach 900. The view keeps 420 px for itself, which `viewMin` changes.

The width a person drags to is remembered under `paneId`. Give each app its own, or pass `paneId=""` to not remember it.

A table can turn into a plain list while a side peek is open: **Settings → Layout → While side peek is open → Show as list**, or `sidePeek: { show: 'list' }` on the view.

[Build a database app](database-app.md) covers where the rows and views are saved.

## Data views beside a page

![A narrow list view with its toolbar, and the open note filling the rest of the window](../images/guides/app-layout/views-beside@2x.png "Data views as the list side")

This is three panes with data views as the list. The views keep their tabs, filters, sorts and layouts, and the open row's page is the largest pane.

- **When it suits:** you read or write at length, and also want to filter, sort or switch layouts to find the next item. The trade-off is that the views are narrow: a table shows a column or two before it scrolls sideways, and a gallery shows one card across. Drag the divider to give them more.
- **On a phone:** the same as three panes: the sidebar, then the view, then the page.

`ViewHost` goes in `MasterDetail`'s `list`. With `rowIn="app"` it draws no page of its own, so there's no peek. It tells the app which row is open, and the app draws the page:

::file[apps/docs/src/layouts/ViewsBeside.svelte#panes]

- `bind:opened` is the open row's id. `onopen` runs each time a row is opened, the open one included, so a phone can show the page again.
- `open="row"` opens a table's row on a click anywhere in it. Without it, a table has an Open button on each row.
- `beside` tells a table there's a page next to it, so its columns keep their widths and it scrolls sideways.
- The page is the same one as in three panes, a `PageShell` with a `PageEditor`.

The details pane works here too, and the row's properties can be edited in it:

![The same layout with the note's topic, date and pinned box in a pane at the right](../images/guides/app-layout/views-beside-properties@2x.png "With the properties pane open")

`PageProperties` draws them from the views' own model, `host.model()`:

::file[apps/docs/src/layouts/ViewsBeside.svelte#properties]

## Actions on several rows

In a list, gallery, board or calendar view, a person selects several rows with ⌘-click, Shift-click or a box dragged from empty space, then right-clicks one to act on all of them: edit a property, duplicate, delete. A row that's open beside the view counts as selected already, so ⌘-clicking another selects both. A table also shows a bar over its toolbar with the same actions.

The other layouts show no bar, because one floating over them would cover their rows. If people work through your list in bulk, as in an inbox, turn on a bar at the view's foot. It takes its room from the rows, so it never covers one:

```svelte
<ViewHost {source} {view} selectionBar="foot">
	{#snippet selectionActions(rows)}
		<BarButton icon="lucide:circle-check" label="Close conversations" short="Close" onclick={() => close(rows)} />
	{/snippet}
</ViewHost>
```

- `selectionBar="foot"` shows the bar in every layout once two rows are selected. It has the count, **Clear selection**, **Select all**, a button for each property the view shows, **Delete** and a ⋯ menu with the rest.
- `selectionActions` adds your app's own buttons before those. It gets the selected rows' ids.
- `menu` adds your items to the right-click menu, and to the bar's ⋯ menu.

In a narrow pane, the bar's labels change to icons with tooltips.

A `ListPane` selects one row unless you pass `multiple`. Then `picked` holds the selected rows' keys, and you draw a `BulkActionBar` under the list:

::file[apps/catalog/src/examples/part/bulkactionbar.svelte#pane]

## The sidebar

`Sidebar` has three modes. Bind `mode` to read or set it:

| Mode     | What shows                                                                  | How to get there                                               |
| -------- | --------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `open`   | Icons and labels, 208 px wide, with an edge to drag                         | The default                                                    |
| `rail`   | Icons only; a label is the icon's tooltip                                   | The sidebar's own button, with `collapse="rail"` (the default) |
| `hidden` | Nothing. Pointing at the window's edge brings the sidebar out over the page | The sidebar's own button, with `collapse="hidden"`             |

![The sidebar as a narrow strip of icons](../images/guides/app-layout/sidebar-rail@2x.png "The rail")

- While the sidebar is hidden, the main area's header shows the button that brings it back. Pass `sidebarToggle` to `PageHeader` or `ListHeader`. `ViewHost` shows it on its own.
- `id` remembers the width a person drags to, and whether they collapsed the sidebar. A `mode` you give a value yourself wins over the remembered one.
- Pass `header`, `toolbar` and `footer` snippets for what stays put while the rows scroll.

### Pages that change outside the app

`ReactiveTree` from `@parasolui/tree/svelte` holds the pages a sidebar shows. When they come from a server or a folder of files, give it the new listing with `sync`. It works out which pages were added, changed or removed, and only their rows are drawn again:

```ts
tree.sync(await api.pages()) // every page
tree.sync(await readFolder(id), { parent: id }) // one folder that changed on disk
```

- With `parent`, the listing is everything right inside that page, pages in the trash too. Without it, the listing is the whole tree, and a page it leaves out is removed.
- Pass new objects. An object you changed in place is the one the tree already holds, so `sync` takes it as unchanged.

### The Theme menu in the footer

`footer` is pinned to the bottom of the sidebar, in the rail and in the phone's drawer too. `ThemeMenu` takes a `SidebarItem` as its button. It opens beside the sidebar, or upward on a phone:

::file[apps/docs/src/layouts/OnePage.svelte#foot]

The starter has this set up, with Settings above it.

## The page's header

`PageHeader` holds the page's title, and its buttons at the end. When the header gets narrow, `BarButton`s change to their `short` labels and then to icons with tooltips, so the header never wraps. The `primary` one keeps its label the longest.

`heading` lets you rename the title in place, `description` adds a line under it, and `leading` and `meta` put things on each side of it.

## On a phone

The shell has two ways to show the sidebar on a phone. Use one or the other.

**A drawer.** The page shows first, and the sidebar opens over it. Draw `SidebarDrawer` in place of `Sidebar` when `viewport.phone` is true, and open it from `PageHeader`'s `onmenu`, as [Sidebar and one page](#sidebar-and-one-page) does.

![The sidebar open as a drawer over a note on a phone](../images/guides/app-layout/phone-drawer@2x.png "The drawer")

**A stack.** Pass `stack` to `DesktopShell`. Under 560 px the sidebar is the first screen, full width, and picking a row slides the main area over it. Back returns to it. The other four layouts here do this, with one shell:

::file[apps/docs/src/layouts/Shell.svelte#shell]

![The list of notes on a phone, with Back at the top left](../images/guides/app-layout/phone-list@2x.png "The list, one step in from the sidebar")

![A note on a phone, with a button back to Notes](../images/guides/app-layout/phone-page@2x.png "The open note, one more step in")

- A row that opens a menu or a dialog, such as Theme, gets `push={false}`, or pressing it slides the main area in.
- `sidebarToggle` on the main area's header shows Back there.
- `narrow` is true while the shell is stacked. Bind it for anything the app draws differently on a phone.

### What Back closes

In a full-window shell on a phone, the browser's Back (and the phone's back gesture) closes whatever is open on top: Settings, the Theme menu, the command bar, a dialog, the drawer or a picture in the lightbox. After that it goes back a step in the app. Closing one with its own button leaves nothing extra in the history.

For a full-screen layer of your own, call `backLayer` while its component starts:

```ts
import { backLayer } from '@parasolui/ui/back-layer'

backLayer({ open: () => open, close: () => (open = false) })
```
