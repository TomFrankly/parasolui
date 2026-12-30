<script lang="ts" module>
	/** One small app shows both: its action acts on the view's selection, and writes two sources as one undo step. */
	export const also = ['part:transactall']
</script>

<!--
  Loading, below: switch Loading on and each layout draws a skeleton of itself.

  A gallery visit and its Journal, two sources in two views. Select artworks in the table (the row
  gutter, ⌘ or Shift, or a value) and press Mark seen: the app's action (an ActionRegistry action,
  its `enabled` and `labelNow` reading `host.selection()`) marks every target and writes a Journal
  entry for each, so ⌘Z in either view takes back the marks and their entries together. Tick Seen
  in the table itself and the entry comes too, in that edit's undo step: followWrites runs the app's
  follow-on write for the view's own edit. The view's keys (↓ ↑ ⌘↵ ⌫ ⌘/ / Esc) are in the same
  registry through `host.actions()`, so a palette would list them beside Mark seen.
-->
<script lang="ts">
	import { MemorySource, ViewHost, followWrites, persistedViews } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'
	import { ActionRegistry } from '@parasolui/ui/actions'
	import { Button } from '@parasolui/ui/button'
	import { EmptyState } from '@parasolui/ui/desktop'
	import { announce } from '@parasolui/ui/a11y'
	import { Switch } from '@parasolui/ui/switch'
	import { FIELDS, sampleRows } from '@parasolui/views/sample'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { HARBOUR, LIGHTHOUSE } from '../../sample-pictures'

	const WORK: Field[] = [
		{ id: 'name', name: 'Artwork', type: 'text', primary: true, readOnly: true },
		{ id: 'kind', name: 'Department', type: 'text', readOnly: true },
		// `description`: the tooltip on the property's name in the table's header.
		{ id: 'seen', name: 'Seen', type: 'checkbox', description: 'Ticked once you have seen it. Each one seen adds a Journal entry.' },
	]
	const LOG: Field[] = [{ id: 'entry', name: 'Entry', type: 'text', primary: true }]
	const WORKS = [
		['Wheat Field with Cypresses', 'European Paintings'],
		['The Great Wave', 'Asian Art'],
		['Washington Crossing the Delaware', 'The American Wing'],
		['The Harvesters', 'European Paintings'],
		['Armor of George Clifford', 'Arms and Armor'],
	]

	const visit = new MemorySource(WORK, WORKS.map(([name, kind], i) => ({ id: `w${i + 1}`, values: { name, kind } })))
	// The Journal's rows are written by the app, never added by hand (ViewHost: `can.addRow = false`).
	const journal = new MemorySource(LOG, [])
	journal.can.addRow = false
	const visitView = $state(makeView(WORK, { name: 'Visit' }))
	const logView = $state(makeView(LOG, { name: 'Journal', kind: 'list' }))

	let host = $state<ReturnType<typeof ViewHost>>()
	const nameOf = (row: string) => String(visit.cell(row, 'name').value ?? '')
	const seen = (row: string) => visit.cell(row, 'seen').value === true
	const targets = () => host?.selection().targets ?? []
	/** Marks the targets seen, or (when they all are) not seen; each one seen writes a Journal entry. */
	function toggleSeen(rows: string[]) {
		const now = rows.some((r) => !seen(r))
		const what = rows.length === 1 ? nameOf(rows[0]) : `${rows.length} artworks`
		// The Journal entries come from followWrites below, in this write's undo step.
		visit.write(rows.map((row) => ({ row, field: 'seen', value: now })), now ? `Mark ${what} seen` : `Mark ${what} not seen`)
		announce(now ? `${what} seen. ${rows.length === 1 ? 'Journal entry' : 'Journal entries'} added.` : `${what} not seen any more.`)
		host?.focus()
	}
	// Every work seen writes a Journal entry, wherever it's marked: this action, or Seen ticked in the
	// table, pasted or filled. The entries undo and redo with the mark.
	followWrites(
		visit,
		(written) => {
			for (const { row } of written) if (seen(row)) journal.write([{ row: journal.addRow(), field: 'entry', value: `Saw ${nameOf(row)}` }])
		},
		{ fields: ['seen'], also: [journal] },
	)
	const actions = new ActionRegistry().register({
		id: 'artwork.seen',
		label: 'Mark seen',
		labelNow: () => {
			const rows = targets()
			const what = rows.length > 1 ? ` ${rows.length}` : ''
			return rows.length && rows.every(seen) ? `Mark${what} not seen` : `Mark${what} seen`
		},
		group: 'Artworks',
		enabled: () => targets().length > 0,
		run: () => toggleSeen(targets()),
	})
	const markAction = actions.get('artwork.seen')!
	// The view's own keys, in the same registry, once the host is there.
	let registered = false
	$effect(() => {
		if (!host || registered) return
		actions.register(...host.actions('visit', 'Visit'))
		registered = true
	})
	const sel = $derived(host?.selection())

	// Loading: a few of the sample's properties, all shown. An app's source before its
	// first fetch has no rows, so each layout draws a skeleton of itself.
	const sampleFields = FIELDS.filter((f) => ['feature', 'picture', 'area', 'status', 'priority'].includes(f.id))
	const loadView = $state(makeView(sampleFields, { name: 'Features' }))
	const loaded = new MemorySource(sampleFields, sampleRows())
	const waiting = new MemorySource(sampleFields, [])
	const errView = $state(makeView(sampleFields, { name: 'Features' }))
	let loading = $state(true)
	let slow = $state(false)
	// Failed (the error state): Retry "fetches" again; the second try works.
	let failed = $state<string | null>('The network didn\u2019t answer in 15 seconds.')
	const errored = new MemorySource(sampleFields, [])
	function retry() {
		failed = null
		errored.load(sampleRows())
	}

	// Shown by the app: a notes list whose open note shows in the app's own writing pane,
	// not a row page; the app's Pin in the row menu, and its own Rename button.
	const NOTE: Field[] = [
		{ id: 'title', name: 'Title', type: 'text', primary: true },
		{ id: 'pinned', name: 'Pinned', type: 'checkbox', icon: 'lucide:pin' },
		{ id: 'text', name: 'Text', type: 'text' },
	]
	const notes = new MemorySource(NOTE, [
		{ id: 'n1', values: { title: 'Groceries', text: 'Oats, coffee, lemons.' } },
		{ id: 'n2', values: { title: 'Trip ideas', text: 'Lisbon in spring; the coast by train.' } },
		{ id: 'n3', values: { title: 'Reading list', text: 'Two novels and a book on gardens.' } },
	])
	const noteView = $state(makeView(NOTE, { name: 'Notes', kind: 'list' }))
	let notesHost = $state<ReturnType<typeof ViewHost>>()
	let note = $state<string | null>(null)
	let openedBy = $state('')
	// `onopen` comes again for a click on the note already open: the count of opens in a row.
	let opens = $state({ id: '', n: 0 })
	const opened = (id: string, as: string) => {
		opens = { id, n: opens.id === id ? opens.n + 1 : 1 }
		openedBy = `The view opened ${notes.cell(id, 'title').value} (${as})${opens.n > 1 ? `, ${opens.n} times` : ''}`
	}
	const pinned = (rows: string[]) => rows.every((r) => notes.cell(r, 'pinned').value === true)
	// The app's own card cover: a file library whose pictures show as themselves and whose other files
	// show a tile of their type in the same cover box (a video or audio file would show its player).
	const FILE: Field[] = [
		{ id: 'name', name: 'Name', type: 'text', primary: true, readOnly: true },
		{ id: 'pic', name: 'Image', type: 'image', readOnly: true },
		{ id: 'type', name: 'Type', type: 'text', readOnly: true },
	]
	const files = new MemorySource(FILE, [
		{ id: 'f1', values: { name: 'Harbour.jpg', pic: HARBOUR, type: 'JPEG' } },
		{ id: 'f2', values: { name: 'Annual report.pdf', pic: null, type: 'PDF' } },
		{ id: 'f3', values: { name: 'Lighthouse.png', pic: LIGHTHOUSE, type: 'PNG' } },
	])
	const fileView = $state(makeView(FILE, { name: 'Files', kind: 'gallery', gallery: { size: 's', cover: 'pic', fit: 'contain', showNames: false, masonry: true } }))
	const inboxView = $state(makeView(FILE, { name: 'Files', kind: 'list' }))
	// Rows stay put while you edit them (`holdRows`): drafts sorted by due date, kept to Drafts.
	const TASK: Field[] = [
		{ id: 'title', name: 'Title', type: 'text', primary: true },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'draft', label: 'Draft', hue: 'gray' }, { id: 'live', label: 'Published', hue: 'green' }] },
		{ id: 'due', name: 'Due', type: 'number' },
	]
	const DRAFTS = ['Spring menu', 'Opening hours', 'Team page', 'Press kit', 'Gift cards', 'Allergen list']
	const drafts = () => DRAFTS.map((title, i) => ({ id: `d${i + 1}`, values: { title, status: 'draft', due: (i + 1) * 10 } }))
	const draftView = (name: string) => makeView(TASK, { name, sorts: [{ field: 'due', dir: 'asc' }], filters: [{ id: 'drafts', field: 'status', op: 'is', value: 'draft' }] })
	const held = new MemorySource(TASK, drafts())
	const heldView = $state(draftView('Drafts'))
	const moving = new MemorySource(TASK, drafts())
	const movingView = $state(draftView('Drafts'))
	// A narrow pane (300px), as a CMS's list beside its document: unsaved changes and search each take a row under the toolbar.
	const narrowFields = FIELDS.filter((f) => ['feature', 'area', 'status', 'priority'].includes(f.id))
	const narrowViews = persistedViews('parasol-catalog:narrow-views', () => narrowFields, () => [makeView(narrowFields, { name: 'All features' })], { drafts: true })
	const narrowSource = new MemorySource(narrowFields, sampleRows())
	// Opens with a sort and a filter not yet saved, so Reset and Save show.
	narrowViews.view.sorts = [{ field: 'priority', dir: 'desc' }]
	narrowViews.view.filters = [{ id: 'narrow-status', field: 'status', op: 'is', value: 'building' }]
	// A read-only list of orders: the rows change elsewhere, so the view only sorts, filters and opens them.
	const ORDER: Field[] = [
		{ id: 'order', name: 'Order', type: 'text', primary: true },
		{ id: 'customer', name: 'Customer', type: 'text' },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'open', label: 'Open', hue: 'blue' }, { id: 'shipped', label: 'Shipped', hue: 'green' }] },
		// `hide-year`: "Mar 4" this year, "Nov 12, 2025" before; `emptyText`: what a missing value shows.
		{ id: 'placed', name: 'Placed', type: 'date', dateFormat: 'hide-year' },
		{ id: 'items', name: 'Items', type: 'number', emptyText: '–' },
		// A read-only checkbox still draws as a checkbox, ticked or not.
		{ id: 'paid', name: 'Paid', type: 'checkbox' },
		// `highlightOverdue`: red once the day has passed, unless the order is paid.
		{ id: 'due', name: 'Payment due', type: 'date', dateFormat: 'hide-year', highlightOverdue: { done: 'paid' } },
	]
	const thisYear = new Date().getFullYear()
	const orders = new MemorySource(ORDER, [
		['SO-1042', 'Ada Park', 'open', `${thisYear}-03-04`, 3, false],
		['SO-1041', 'Ben Ortiz', 'shipped', `${thisYear}-02-18`, 1, true],
		['SO-1040', 'Chloe Hart', 'open', `${thisYear}-01-09`, null, false],
		['SO-1039', 'Dev Rao', 'shipped', `${thisYear - 1}-11-12`, 5, true],
	].map(([order, customer, status, placed, items, paid], i) => ({ id: `o${i + 1}`, values: { order, customer, status, placed, items, paid, due: `${thisYear - 1}-12-15` } })))
	const orderViews = $state([
		makeView(ORDER, { id: 'all', name: 'All orders' }),
		makeView(ORDER, { id: 'open', name: 'Open', filters: [{ id: 'open-only', field: 'status', op: 'is', value: 'open' }] }),
		makeView(ORDER, { id: 'shipped', name: 'Shipped', filters: [{ id: 'shipped-only', field: 'status', op: 'is', value: 'shipped' }] }),
	])
	let orderView = $state(orderViews[0])
	let orderOpened = $state('')
	/** Each tab's count: the open orders on Open, none on the rest. */
	const ordersSaved = {
		get all() {
			return orderViews
		},
		select: (id: string) => (orderView = orderViews.find((v) => v.id === id) ?? orderView),
		count: (v: { id: string }) => (v.id === 'open' ? orders.rows.filter((r) => orders.cell(r, 'status').value === 'open').length : undefined),
	}
	// The app's own New: it names the note and opens it in its pane, so the view starts no rename (`addRow({ rename: false })`).
	function newNote() {
		const id = notesHost?.addRow({ rename: false })
		if (!id) return
		notes.write([{ row: id, field: 'title', value: `Note ${notes.rows.length}` }])
		note = id
	}
	// Notes dragged out of the list onto the pane's Pinned box are pinned (`rowDrop`); it takes only notes not all pinned yet.
	const pinDrop = { accepts: (rows: string[]) => !pinned(rows), drop: (rows: string[]) => notes.write(rows.map((row) => ({ row, field: 'pinned', value: true })), 'Pin') }
	const pin = (rows: string[]) => notes.write(rows.map((row) => ({ row, field: 'pinned', value: !pinned(rows) })), pinned(rows) ? 'Unpin' : 'Pin')
	// Reference rows: a mineral guide's entries, as an API would send them. Each one's description is
	// its page (`body`), shown locked (`pageText="read"`); only Collected is the reader's to change.
	const MINERAL: Field[] = [
		{ id: 'name', name: 'Mineral', type: 'text', primary: true, readOnly: true },
		{ id: 'luster', name: 'Luster', type: 'choice', readOnly: true, options: [{ id: 'glassy', label: 'Glassy', hue: 'blue' }, { id: 'metallic', label: 'Metallic', hue: 'gray' }, { id: 'pearly', label: 'Pearly', hue: 'violet' }] },
		{ id: 'hardness', name: 'Hardness', type: 'number', readOnly: true },
		{ id: 'collected', name: 'Collected', type: 'checkbox' },
	]
	const MINERALS = [
		['Duskspar', 'glassy', 6, 'Violet at dusk and clear by noon. It forms in long blades along old lava tubes.'],
		['Lumenite', 'pearly', 3, 'Soft enough to scratch with a coin. It glows faintly for an hour after it has been in the sun.'],
		['Frostquartz', 'glassy', 7, 'Cold to the touch even in summer. Miners once kept it in their packs to keep bread fresh.'],
		['Emberine', 'metallic', 5, 'Its seams run red when it is wet. Polished, it was traded as a charm against fevers.'],
		['Hollowstone', 'metallic', 4, ''],
	] as const
	/** Plain text as a page: a paragraph, or no page for no text. */
	const textDoc = (text: string) => (text ? { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } : null)
	class MineralSource extends MemorySource {
		#pages = new Map(MINERALS.map(([, , , text], i) => [`m${i + 1}`, textDoc(text)]))
		body(row: string) {
			return this.#pages.get(row) ?? null
		}
	}
	const minerals = new MineralSource(MINERAL, MINERALS.map(([name, luster, hardness], i) => ({ id: `m${i + 1}`, values: { name, luster, hardness, collected: false } })))
	// The entries come from the API: no New row or Duplicate (`can.addRow = false`).
	minerals.can.addRow = false
	const mineralView = $state(makeView(MINERAL, { name: 'Minerals' }))
</script>

<div class="demo">
	<div class="bar">
		<Button size="sm" variant="secondary" disabled={!actions.isEnabled(markAction)} onclick={() => actions.run('artwork.seen')} data-testid="mark-seen">{actions.labelOf(markAction)}</Button>
		<span class="said" data-testid="selection-said">{sel?.rows.length ? `${sel.rows.length} selected` : sel?.cursor ? `On ${nameOf(sel.cursor)}` : 'Select artworks in the table'}</span>
	</div>
	<div class="views">
		<div class="view" data-testid="visit-view"><ViewHost bind:this={host} source={visit} view={visitView} paneId="example-visit" newRow="top" trash /></div>
		<div class="view" data-testid="journal-view"><ViewHost source={journal} view={logView} paneId="example-journal">
				{#snippet empty()}<EmptyState icon="lucide:notebook-pen" title="Nothing seen yet" description="Mark an artwork seen, and its Journal entry appears here." />{/snippet}
			</ViewHost></div>
	</div>

	<h3 class="text-title font-medium">Shown by the app</h3>
	<div class="notes" data-testid="example-app-row">
		<div class="view"><ViewHost bind:this={notesHost} source={notes} view={noteView} paneId="example-notes" rowIn="app" clickToEdit={false} rowDrop={pinDrop} deleteWords={{ label: 'Move to Trash', done: (what) => `Moved ${what} to the Trash` }} beside={!!note} bind:opened={note} onopen={opened}>
				{#snippet menu(m)}
					<DropdownMenu.Item onSelect={() => pin(m.rows)} data-testid="menu-pin"><ParasolIcon name={pinned(m.rows) ? 'lucide:pin-off' : 'lucide:pin'} />{pinned(m.rows) ? 'Unpin' : 'Pin'}</DropdownMenu.Item>
				{/snippet}
			</ViewHost></div>
		<section class="pane" aria-label="Writing pane" data-testid="writing-pane">
			{#if note}
				<div class="flex items-center justify-between gap-2">
					<h4 class="text-title font-medium">{notes.cell(note, 'title').value}{#if notes.cell(note, 'pinned').value === true}<ParasolIcon name="lucide:pin" class="text-muted-foreground ml-2 inline size-4" />{/if}</h4>
					<Button size="sm" variant="ghost" onclick={() => notesHost?.rename(note!)} data-testid="app-rename">Rename</Button>
				</div>
				<p>{notes.cell(note, 'text').value}</p>
			{:else}<p class="text-muted-foreground">Open a note (⌘↵ or a double-click) and it shows here.</p>{/if}
			<p class="text-label text-muted-foreground" data-testid="opened-by">{openedBy}</p>
			<Button size="sm" variant="secondary" class="self-start" onclick={newNote} data-testid="app-new-note">New note</Button>
			<div class="pin-drop" data-row-drop="pinned" data-testid="pin-drop"><ParasolIcon name="lucide:pin" class="size-4" />Pinned</div>
		</section>
	</div>
	<p class="text-label text-muted-foreground">`rowIn="app"`: the view draws no row page; it marks the open note, and the app shows it in its own pane (`bind:opened`, `onopen`). A note's text is what it says, not a value to edit in the list, so a click anywhere on a note opens it (`clickToEdit={false}`); a click on the note already open calls `onopen` again, for an app that put its page away. The row menu (right-click or ⌘/) has the app's Pin above Move to Trash (`menu`; `deleteWords` names the delete and its toast, for an app whose deleted notes go to a Trash), and the pane's Rename starts the view's own rename in place (`host.rename(id)`). Drag a note out of the list onto Pinned to pin it (`rowDrop`: the app's targets outside the view, marked `data-row-drop`). The pane's New note adds a note named by the app and opens it there (`host.addRow({'{'} rename: false {'}'})`: no rename starts in the list). `beside` says the pane is open beside the view, so a table there keeps its column widths and scrolls sideways.</p>

	<h3 class="text-title font-medium">Rows stay put while you edit them</h3>
	<div class="views">
		<div class="view" data-testid="example-hold-rows"><ViewHost source={held} view={heldView} paneId="example-hold-rows" holdRows /></div>
		<div class="view" data-testid="example-hold-rows-off"><ViewHost source={moving} view={movingView} paneId="example-hold-rows-off" /></div>
	</div>
	<p class="text-label text-muted-foreground">Both views are drafts sorted by Due. Left, `holdRows`: change a draft's Due or set its Status to Published (in the table or in its page) and it stays where it is while you edit; once you're done (the value kept, or the title left) it moves to its place or leaves the view. Right, without it (the default): the row moves or goes on the change itself.</p>

	<h3 class="text-title font-medium">The app's own card cover</h3>
	<div class="border-border h-[22rem] overflow-hidden rounded-lg border" data-testid="example-card-cover">
		<ViewHost source={files} view={fileView} paneId="example-files" onnew={() => files.addRow()} newLabel="New file" exportCSV moreMenu={() => [{ id: 'download-all', label: 'Download all files', icon: 'lucide:folder-down', run: () => announce('Download would save every file') }]}>
			{#snippet header()}<p class="files-head" data-testid="files-head">{files.rows.length} files · {files.rows.filter((r) => files.cell(r, 'type').value === 'PDF').length} PDF</p>{/snippet}
			{#snippet end()}<Button size="sm" variant="secondary" onclick={() => announce('Upload would open the file picker')} data-testid="files-upload"><ParasolIcon name="lucide:upload" />Upload</Button>{/snippet}
			{#snippet cardCover(c)}
				{#if files.cell(c.id, 'type').value === 'PDF'}<div class="file-tile"><ParasolIcon name="lucide:file-text" class="size-8" />PDF</div>{:else}{@render c.picture()}{/if}
			{/snippet}
		</ViewHost>
	</div>
	<p class="text-label text-muted-foreground">`cardCover` draws in a card's cover box in place of the image: here a tile for a PDF; in a media library, a video's or a sound's player. It gets the card's own image (`c.picture`, lazy and holding its width and height) to draw for the rest. Above the view, `header` holds the app's own summary; at the toolbar's end, `end` holds its Upload and `onnew` draws the New button (`newLabel`), which turns into an icon when the toolbar is narrow. The ⋯ menu holds only what the app turns on: `exportCSV` adds Export as CSV and `moreMenu` the app's Download all files. With neither, as in the views above, there's no ⋯ button.</p>

	<h3 class="text-title font-medium">Compact toolbar</h3>
	<div class="border-border h-[18rem] max-w-md overflow-hidden rounded-lg border" data-testid="example-compact">
		<ViewHost source={files} view={inboxView} paneId="example-compact" toolbar="compact" sidebarToggle={false} exportCSV>
			{#snippet lead()}<span class="compact-name">Files <span class="text-muted-foreground tabular-nums">{files.rows.length}</span></span>{/snippet}
		</ViewHost>
	</div>
	<p class="text-label text-muted-foreground">`toolbar="compact"`, for one fixed view whose app lists its views in a sidebar: the view's name (`lead`), then search, Settings and ⋯ (here with Export as CSV, from `exportCSV`). Properties, Filter, Sort and Group are in Settings, whose button counts the rules and sorts. In a DesktopShell the toolbar starts with the hidden sidebar's button; `sidebarToggle={false}` leaves it out, for an app with its own way back to the sidebar.</p>

	<h3 class="text-title font-medium">Read-only, with counted tabs</h3>
	<div class="border-border h-[18rem] max-w-xl overflow-hidden rounded-lg border" data-testid="example-read-only">
		<ViewHost source={orders} view={orderView} views={ordersSaved} paneId="example-read-only" toolbar="compact" tabs readOnly open="row" rowIn="app" onopen={(id) => (orderOpened = `Opened ${orders.cell(id, 'order').value}`)} />
	</div>
	<p class="text-label text-muted-foreground" data-testid="read-only-opened">{orderOpened || 'Click a row to open it.'} `readOnly` leaves out everything that changes the rows (New, Add a property, Delete, editing values and pages) and, in a table, the row numbers and checkboxes (`rowNumbers` and `checkboxes` bring them back); sorting, filtering, search and the layout still work. `open="row"` opens a row on a click anywhere on it, or ↵, with no Open button. The views' `count` puts a number after a tab's name; `tabs` keeps the tabs in the compact toolbar while they fit. Placed reads "Mar 4" for this year (`dateFormat: 'hide-year'`) and Items shows "–" for no value (`emptyText`).</p>

	<h3 class="text-title font-medium">Reference rows: fixed text on each row's page</h3>
	<div class="border-border h-[28rem] overflow-hidden rounded-lg border" data-testid="example-reference-rows">
		<ViewHost source={minerals} view={mineralView} paneId="example-reference-rows" pageText="read" />
	</div>
	<p class="text-label text-muted-foreground">Rows from an API whose text people read but don't change. Open a mineral: its page shows its properties, then its description, which is the row's page (`source.body`) and not a property. `pageText="read"` locks that text: it can be selected and copied but not changed, there's no "Write, or type / for blocks" line, and Hollowstone, with no description, shows nothing under its properties. Collected stays editable on the page and in the table; the properties from the API are `readOnly`, and `can.addRow = false` leaves out New. With `readOnly` on the ViewHost the text is locked the same way, along with everything else.</p>

	<h3 class="text-title font-medium">A narrow pane</h3>
	<div class="border-border h-[22rem] w-[300px] max-w-full overflow-hidden rounded-lg border" data-testid="example-narrow">
		<ViewHost source={narrowSource} view={narrowViews.view} views={narrowViews} tabs={false} paneId="example-narrow" />
	</div>
	<p class="text-label text-muted-foreground">A view whose sorts and filters aren't saved yet (`persistedViews` with `drafts: true`) shows the filter bar, even if it was hidden, with Reset and Save as icon buttons at its end over a fade; the chips scroll sideways under it and never wrap. Saved or reset, the bar goes back to how it was. Under 440px the toolbar has no room for an open search, so the magnifier opens a search row under it, the pane's width; Esc on the empty field or its × closes it.</p>

	<h3 class="text-title font-medium">Loading</h3>
	<div class="flex flex-wrap items-center gap-4">
		<label class="flex items-center gap-2"><Switch bind:checked={loading} data-testid="example-loading" />Loading</label>
		<label class="flex items-center gap-2"><Switch bind:checked={slow} disabled={!loading} data-testid="example-slow" />Taking longer than usual</label>
	</div>
	<div class="border-border h-[28rem] overflow-hidden rounded-lg border" data-testid="example-viewhost">
		<ViewHost source={loading ? waiting : loaded} view={loadView} {loading} slow={slow || undefined} slowAfter={6000} paneId="example-loading" />
	</div>
	<h3 class="text-title font-medium">Failed</h3>
	<div class="flex flex-wrap items-center gap-4">
		<label class="flex items-center gap-2"><Switch checked={!!failed} onCheckedChange={(on) => (failed = on ? 'The network didn\u2019t answer in 15 seconds.' : null)} data-testid="example-failed" />Load failed</label>
	</div>
	<div class="border-border h-[20rem] overflow-hidden rounded-lg border" data-testid="example-viewhost-error">
		<ViewHost source={errored} view={errView} error={failed} onretry={retry} paneId="example-error" />
	</div>
	<p class="text-label text-muted-foreground">A first load that fails draws the view's own error state, what happened and Retry, in place of the layout; with rows already in, a failed reload keeps them and says so at the view's foot. The app passes `error` and `onretry`, never its own EmptyState.</p>
	<p class="text-label text-muted-foreground">Pick Table, List, Gallery or Board in the toolbar. The table shows its real column names at their widths, the board its real columns; the rows, cards and lines are skeletons in the places they'll be. Leave Loading on for 6 seconds and the view says it's taking longer than usual, or turn that on yourself.</p>
</div>

<style>
	.compact-name {
		display: flex;
		gap: var(--parasol-space-1-5);
		padding-inline-start: var(--parasol-space-1);
		font-weight: var(--font-weight-medium);
	}
	.demo {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.said {
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
	/* Side by side where there's room, stacked on a phone. */
	.views {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--parasol-row-h) * 10)), 1fr));
		gap: var(--parasol-space-3);
	}
	.notes {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--parasol-row-h) * 10)), 1fr));
		gap: var(--parasol-space-3);
	}
	.pane {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
	}
	.pin-drop {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-2) var(--parasol-space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		/* A note held over it: ringed as a sidebar row's drop inside. */
		&:global([data-drop-inside]) {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
			box-shadow: inset 0 0 0 var(--parasol-focus-ring-width) var(--parasol-focus-ring-color);
		}
	}
	.files-head {
		margin: 0;
		padding: var(--parasol-space-2) var(--parasol-space-3);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	.file-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--parasol-space-2);
		aspect-ratio: 4 / 3;
		width: 100%;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
	.view {
		/* Room for the toolbar, the five artworks and the status line. */
		height: calc(var(--parasol-row-h) * 13);
		min-width: 0;
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		overflow: hidden;
	}
</style>