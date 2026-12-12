<!--
  Notes: a plain note-taking app built on the kit. The sidebar lists the folders (with Search,
  Settings and Theme at its foot), then the notes in the picked folder (newest first), the open
  note's page, and its headings. Side by side when there's room. When the demo's own box is
  phone-narrow the shell is a stack: home is the folders, with a tab bar of Home, Search and New,
  and a folder's notes, a note and its headings are pushed over it, one at a time, each with Back. Every command is an action in
  the kit's registry, so the keys, the command palette (⌘K), the menus and the buttons run the same
  thing. The data starts from seed.json and is kept in this browser (store.svelte.ts; README.md
  says how the shipped notes are written).
-->
<script lang="ts">
	import { onMount, tick, untrack, type Component } from 'svelte'
	import type { PageEditorHandle, SectionStep } from '@parasolui/editor'
	import {
		CommandPalette,
		DesktopShell,
		DockPane,
		EmptyState,
		ListHeader,
		ListPane,
		ListRow,
		Sidebar,
		SidebarItem,
		SidebarSection,
		Skeleton,
		TabBar,
		type TabBarItem,
		settingsActions,
		shellTooltip,
		treeKeyTarget,
		type ShellTip,
		type SidebarMode,
	} from '@parasolui/ui/desktop'
	import { ActionRegistry, bindingKeys, matchesKey, type Item } from '@parasolui/ui/actions'
	import { isMacOs } from '@parasolui/ui/shortcut-keys'
	import { themeAction } from '@parasolui/ui/theme'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import { PageOutline } from '@parasolui/views'
	import { Breadcrumbs, type Crumb } from '@parasolui/ui/desktop'
	import { DocTabs, TabSet, type DocTab } from '@parasolui/ui/tab-strip'
	import { Tabs, TabsList, TabsTrigger } from '@parasolui/ui/tabs'
	import { FocusExitButton, focusWindow, writingModes } from '@parasolui/ui/writing'
	import { EditableIcon, Icon, IconPicker } from '@parasolui/ui/icon-picker'
	import { emoji, lucideIcons, recentIcons, setIconSources } from '@parasolui/ui/icon-value'
	import type { IconValue } from '@parasolui/ui/icon-value'
	import * as Popover from '@parasolui/ui/popover'
	import type { Hue } from '@parasolui/tokens/hues'
	import { paletteHue } from '../shared/palette-hues'
	import { headingsOf, shortDate, snippet, store, type Folder, type Note } from './store.svelte'
	import { theme } from './theme.svelte'
	import { paperMode } from './paper'
	import Settings, { SETTINGS_PAGES } from './Settings.svelte'

	type Screen = 'notes' | 'page' | 'headings'

	const toaster = createToaster()

	// workaround: the kit picks the phone layout by the window's width; the demo measures its own.
	// The demo's own width, not the window's: on the landing page it sits in a frame on a wide page.
	let width = $state(0)
	const phone = $derived(width > 0 && width < BREAKPOINTS.phone)
	/** Below this the headings pane starts shut (the page's bar opens it). */
	const HEADINGS_FROM = 960
	let headingsOpen = $state(true)
	let headingsPicked = false
	$effect(() => {
		if (!headingsPicked && width > 0) headingsOpen = width >= HEADINGS_FROM
	})
	let screen = $state<Screen>('notes')

	// The shell: the sidebar (on a phone, the stack's home), the palette and Settings.
	let sidebarMode = $state<SidebarMode>('open')
	let sidebarWidth = $state(200)
	/** On a phone: a folder's notes (or a note, or its headings) are pushed over the folders. */
	let pushed = $state(false)
	let tab = $state('home')
	/** Shows one of the phone's panes, pushed over the folders. */
	function show(to: Screen) {
		screen = to
		pushed = true
	}
	let paletteOpen = $state(false)
	let paletteAt = $state<string | null>(null)
	let settingsOpen = $state(false)
	let settingsPage = $state<string | null>(null)

	// The editor loads after the panes.
	let NotePage = $state<Component<any> | null>(null)
	onMount(() => {
		void import('./NotePage.svelte').then((m) => (NotePage = m.default))
	})

	const folder = $derived(store.folders.find((f) => f.id === store.folder) ?? null)
	const notes = $derived(store.notesIn(store.folder))
	const nameOf = (f: Folder | null | undefined) => f?.name || 'Untitled'

	// Folder icons: the kit's icon value, drawn on a tile of its color's tint (the palette's look).
	const FOLDER_ICON: IconValue = { type: 'icon', name: 'lucide:folder' }
	const iconFor = (f: Folder | null | undefined): IconValue => f?.icon ?? FOLDER_ICON
	/** The tile's hue: the icon's color, gray for an uncolored one; none for an emoji or an image. */
	const hueFor = (f: Folder | null | undefined): Hue | undefined => {
		const i = iconFor(f)
		return i.type === 'icon' ? (i.color ?? 'gray') : undefined
	}
	/** The icon in the tile's text color, where no tile is drawn round it (the breadcrumb, menus). */
	const tiledIcon = (f: Folder | null | undefined): IconValue => {
		const i = iconFor(f)
		const hue = hueFor(f)
		return i.type === 'icon' && hue ? { ...i, color: hue } : i
	}
	/** A row's or header's tile, as the custom properties the CSS below draws it from: the tint, and the ink for an uncolored icon. */
	const tileStyle = (f: Folder | null | undefined) => {
		const hue = hueFor(f)
		return hue ? `--notes-tile: var(--parasol-hue-${hue}-tint); --notes-tile-ink: var(--parasol-hue-${hue}-text)` : undefined
	}
	/** For the palette's own tile: the icon without its color (the palette colors it from `hue`). */
	const plainIcon = (f: Folder): IconValue => {
		const i = iconFor(f)
		return i.type === 'icon' ? { type: 'icon', name: i.name } : i
	}
	/** A folder's place, for a list of every folder: its parents' names. */
	const placeOf = (f: Folder) => store.pathTo(f.parent ?? null).map(nameOf).join(' › ') || undefined
	/** Every folder in sidebar order (a parent, then what's inside it). */
	const allFolders = $derived.by(() => {
		const out: Folder[] = []
		const walk = (parent: string | null) => store.foldersIn(parent).forEach((f) => (out.push(f), walk(f.id)))
		walk(null)
		return out
	})

	// workaround: IconPicker opens only from its own button, so a folder's menu anchors one in a Popover.
	// The icon picker, from the header's icon or a folder's menu (beside its row).
	let headerIconOpen = $state(false)
	let pickingFor = $state<string | null>(null)
	const picking = $derived(store.folders.find((f) => f.id === pickingFor) ?? null)
	function changeIcon(id: string) {
		if (id === store.folder && !phone) {
			headerIconOpen = true
			return
		}
		if (phone) pushed = false
		else openSidebar()
		// After the menu has closed and put focus back on its row, so the picker's search keeps it.
		requestAnimationFrame(() => requestAnimationFrame(() => (pickingFor = id)))
	}
	function pickedIcon(icon: IconValue | null) {
		const id = pickingFor
		if (id) store.setIcon(id, icon)
		pickingFor = null
	}
	/** The picker opened from a menu: its search takes focus (not the popover's first button, the rail's). */
	function pickerFocus(e: Event) {
		e.preventDefault()
		requestAnimationFrame(() => root?.ownerDocument.querySelector<HTMLInputElement>('[data-testid="notes-icon-picker"] input')?.focus())
	}
	const groupHue = paletteHue

	// Tabs: each open note is a tab. A note picked in the list (or the palette, or after a delete)
	// shows in the open tab; Open in New Tab, ⌘-click and middle-click make a tab. The page shows the
	// open tab's note, so a folder with no notes leaves it where it was, and closing the last tab
	// leaves none.
	const tabs = new TabSet<string>()
	if (store.note) tabs.open(store.note)
	const note = $derived(store.notes.find((n) => n.id === tabs.doc) ?? null)
	$effect(() => {
		const id = store.note
		const ids = new Set(store.notes.map((n) => n.id))
		untrack(() => {
			if (id && tabs.doc !== id) tabs.open(id)
			const before = tabs.tabs.length
			tabs.keep((d) => ids.has(d))
			// The open tab's note went (deleted, Reset) with nothing picked in its place: its neighbor shows.
			if (tabs.tabs.length !== before && !id) fromTab()
		})
	})
	/** The list follows the open tab: its folder, and its note selected. */
	function fromTab() {
		const n = store.notes.find((x) => x.id === tabs.doc)
		if (!n) {
			store.note = null
			return
		}
		store.pickFolder(n.folder)
		store.note = n.id
	}
	function pickTab(id: string) {
		tabs.select(id)
		fromTab()
	}
	function closeTabs(ids: string[]) {
		tabs.close(ids)
		fromTab()
	}
	/** Opens a note in a tab of its own, after the open one. */
	function openInNewTab(id: string) {
		tabs.open(id, 'new')
		fromTab()
		if (phone) show('page')
	}
	const tabItems = $derived(tabs.tabs.map((t): DocTab => ({ id: t.id, label: store.notes.find((n) => n.id === t.doc)?.title || 'Untitled', icon: 'lucide:file-text' })))
	/** ⌘-click or a middle-click on a note opens it in a new tab, as a browser's link. */
	function newTabClick(e: MouseEvent, id: string) {
		if (phone || !(e.metaKey || e.ctrlKey || e.button === 1)) return
		e.preventDefault()
		e.stopPropagation()
		openInNewTab(id)
	}

	// The writing modes, the kit's: Focus for the window (the sidebar and the side panes step away,
	// and come back as they were), Paper and Hemingway for each note.
	let notesOpen = $state(true)
	let paneWas: { notes: boolean; headings: boolean } | null = null
	focusWindow({
		sidebar: { get: () => sidebarMode, set: (m) => (sidebarMode = m) },
		onchange: (on) => {
			if (on) {
				paneWas = { notes: notesOpen, headings: headingsOpen }
				notesOpen = headingsOpen = false
			} else if (paneWas) {
				notesOpen = paneWas.notes
				headingsOpen = paneWas.headings
				paneWas = null
			}
		},
	})
	// The left panes, outside in (Ulysses' three layouts): the sidebar open, then a rail of icons,
	// then the editor alone. The sidebar shows only beside the notes list, so the notes list's button
	// (first in the note's bar) puts both away, and brings the sidebar back as it was.
	let sidebarWas: SidebarMode = 'open'
	const layout = $derived(!notesOpen ? 1 : sidebarMode === 'open' ? 3 : 2)
	function setLayout(to: 1 | 2 | 3) {
		if (to === 1) {
			if (sidebarMode !== 'hidden') sidebarWas = sidebarMode
			sidebarMode = 'hidden'
			notesOpen = false
		} else {
			sidebarMode = to === 3 ? 'open' : 'rail'
			notesOpen = true
		}
	}
	/** Shows the notes list and the sidebar as it was. */
	function showNotes() {
		setLayout(sidebarWas === 'rail' ? 2 : 3)
	}
	/** The sidebar open with its labels (to rename a folder in it, or anchor its icon picker). */
	function openSidebar() {
		setLayout(3)
	}
	// Each pane keeps the other in step: the notes list dragged shut takes the sidebar with it.
	$effect(() => {
		if (!notesOpen && sidebarMode !== 'hidden' && !writingModes.focus) setLayout(1)
	})
	const LAYOUT_KEYS = ['Mod+1', 'Mod+2', 'Mod+3']
	/** ⌘1–3 stay the demo's while their layout is already showing (its command is off), not the browser's tabs. */
	function layoutKey(e: KeyboardEvent) {
		if (!phone && LAYOUT_KEYS.some((k) => matchesKey(k, e))) e.preventDefault()
	}
	function demoKey(e: KeyboardEvent) {
		if (!commands.handleKey(e)) layoutKey(e)
	}

	const paperOn = $derived(!!note && writingModes.on(note.id, 'paper'))
	const hemingwayOn = $derived(!!note && writingModes.on(note.id, 'hemingway'))
	// workaround: the writing modes' default keys aren't exported, so they're repeated here.
	const MODE_KEYS = { focus: 'Mod+Shift+M', hemingway: 'Mod+Alt+E', paper: 'Mod+Alt+P' }
	function setMode(mode: 'focus' | 'hemingway' | 'paper', on: boolean) {
		if (mode === 'focus') writingModes.focus = on
		else if (note && mode === 'paper') void paperMode(note.id, on)
		else if (note) writingModes.set(note.id, mode, on)
	}

	// The open note's place: its folders from the top, then itself.
	const crumbs = $derived<Crumb[]>(note ? [...store.pathTo(note.folder).map((f) => ({ id: f.id, label: nameOf(f), icon: tiledIcon(f) })), { id: note.id, label: note.title || 'Untitled', icon: 'lucide:file-text' }] : [])
	/** A breadcrumb's folder: picked in the sidebar, which shows (its parents open). Its own folder keeps the note. */
	function crumbTo(id: string) {
		if (id === note?.folder) fromTab()
		else store.pickFolder(id)
		if (phone) {
			screen = 'notes'
			return
		}
		for (const f of store.pathTo(id).slice(0, -1)) store.setOpen(f.id, true)
		if (sidebarMode === 'hidden') showNotes()
		void tick().then(() => folderRow(id)?.focus())
	}
	const counts = $derived(Object.fromEntries(store.folders.map((f) => [f.id, store.notes.filter((n) => n.folder === f.id).length])))

	// The open note's headings, and the one whose section is shown.
	const heads = $derived(headingsOf(note?.doc))
	let section = $state<SectionStep[]>([])
	let sectionOf = ''
	$effect(() => {
		if (note?.id !== sectionOf) {
			sectionOf = note?.id ?? ''
			section = []
		}
	})
	/** The path to heading `i`: the headings it sits under, outermost first, then itself. */
	function pathTo(i: number): SectionStep[] {
		const path: SectionStep[] = [{ level: heads[i].level, text: heads[i].text }]
		for (let j = i - 1; j >= 0 && path[0].level > 1; j--) if (heads[j].level < path[0].level) path.unshift({ level: heads[j].level, text: heads[j].text })
		return path
	}
	const shownSection = $derived(section.length ? heads.findIndex((_, i) => JSON.stringify(pathTo(i)) === JSON.stringify(section)) : -1)

	let editor = $state<PageEditorHandle | null>(null)

	// Saving: a moment after a change, and when the page is left.
	$effect(() => {
		void [store.version, store.folders, store.notes, store.folder, store.note]
		const timer = setTimeout(() => store.save(), 300)
		return () => clearTimeout(timer)
	})
	$effect(() => {
		const leave = () => {
			editor?.flush()
			store.save()
		}
		window.addEventListener('pagehide', leave)
		return () => window.removeEventListener('pagehide', leave)
	})
	$effect(() => {
		if (store.saveError) toaster.error(store.saveError, { id: 'notes-save' })
	})

	// Lists and keys.
	let root = $state<HTMLElement | null>(null)
	let noteList = $state<ListPane<Note> | null>(null)
	/** Enter is being handled: ListPane's `onopen` runs on a click too, and side by side a click only selects. */
	let entering = false
	function enterKey(e: KeyboardEvent) {
		if (e.key !== 'Enter') return
		entering = true
		setTimeout(() => (entering = false))
	}
	function inField(e: KeyboardEvent) {
		return !!(e.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')
	}
	/** A folder's row in the sidebar. */
	const folderRow = (id: string | null) => (id ? root?.querySelector<HTMLElement>(`[data-tree-node="${CSS.escape(id)}"]`) : null)

	// Folders.
	/** Picks a folder. From the keys (↵, →) the keyboard goes on to its notes, side by side. */
	function pickFolder(id: string, fromKeys = false) {
		store.pickFolder(id)
		if (phone) show('notes')
		else if (fromKeys) void tick().then(() => noteList?.focus())
	}
	const hasKids = (f: Folder) => store.folders.some((x) => x.parent === f.id)
	/** Picks a folder from anywhere (the palette): its parents open, so its row shows. */
	function goToFolder(id: string) {
		for (const f of store.pathTo(id).slice(0, -1)) store.setOpen(f.id, true)
		pickFolder(id)
	}
	function folderKeys(e: KeyboardEvent, f: Folder) {
		if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
		const to = treeKeyTarget([...(root?.querySelectorAll<HTMLElement>('[data-tree-node]') ?? [])], e.currentTarget as HTMLElement, e.key)
		if (to) {
			e.preventDefault()
			to.focus()
			to.scrollIntoView({ block: 'nearest' })
		} else if (e.key === 'ArrowRight' && hasKids(f) && !f.open) {
			// The row opens (SidebarItem's own →).
		} else if (e.key === 'ArrowRight' && !phone) {
			e.preventDefault()
			pickFolder(f.id, true)
		} else if (e.key === 'ArrowLeft' && !(hasKids(f) && f.open) && f.parent) {
			// A closed folder's ←: up to the folder it's in (Finder's, Notion's).
			e.preventDefault()
			folderRow(f.parent)?.focus()
		} else if (e.key === 'F2') {
			e.preventDefault()
			renaming = f.id
		}
	}

	let renaming = $state<string | null>(null)
	/** What the folders' right-click menu was opened for. */
	let folderMenuFor = $state<unknown>()
	let noteMenuFor = $state<unknown>()

	function renamed(id: string, text: string | null) {
		if (text) store.renameFolder(id, text)
		renaming = null
		void tick().then(() => folderRow(id)?.focus())
	}
	function newFolder(parent: string | null = null) {
		const f = store.addFolder('New Folder', parent)
		renaming = f.id
		// The name is typed in the sidebar: on a phone, the stack's home.
		if (phone) pushed = false
		else openSidebar()
	}
	function deleteFolder(id: string) {
		const done = store.deleteFolder(id)
		const also = [done.folders && (done.folders === 1 ? '1 folder' : `${done.folders} folders`), done.count && (done.count === 1 ? '1 note' : `${done.count} notes`)].filter(Boolean)
		toaster.success(`Deleted ${nameOf(done.folder)}${also.length ? ` and ${also.join(' and ')} inside` : ''}`, { action: { label: 'Undo', undo: true, onClick: done.undo } })
	}

	// Notes.
	function openNote(fromKeys = entering) {
		if (phone) show('page')
		else if (fromKeys) editor?.view.focus()
	}
	/** Opens a note from anywhere (the palette): its folder, then the note. */
	function goToNote(id: string) {
		const n = store.notes.find((x) => x.id === id)
		if (!n) return
		store.pickFolder(n.folder)
		store.note = n.id
		if (phone) show('page')
	}
	function noteKeys(e: KeyboardEvent) {
		if (inField(e) || e.metaKey || e.ctrlKey || e.altKey) return
		if (e.key === 'ArrowRight' && note) {
			e.preventDefault()
			openNote(true)
		} else if (e.key === 'ArrowLeft' && !phone && sidebarMode !== 'hidden') {
			e.preventDefault()
			folderRow(store.folder)?.focus()
		} else if ((e.key === 'Backspace' || e.key === 'Delete') && note) {
			e.preventDefault()
			deleteNote(note.id)
		}
	}
	async function newNote() {
		const n = store.addNote()
		if (!n) return
		if (phone) show('page')
		// The new note's title, once its page is drawn.
		await tick()
		requestAnimationFrame(() => root?.querySelector<HTMLTextAreaElement>('[data-testid="notes-page"] textarea')?.focus())
	}
	function deleteNote(id: string) {
		const done = store.deleteNote(id)
		if (!done) return
		if (phone && screen === 'page') screen = 'notes'
		toaster.success(`Deleted ${done.note.title || 'Untitled'}`, { action: { label: 'Undo', undo: true, onClick: done.undo } })
	}
	function moveNote(id: string, to: Folder) {
		store.moveNote(id, to.id)
		toaster.success(`Moved to ${nameOf(to)}`)
	}

	// The data.
	function exportData() {
		const url = URL.createObjectURL(new Blob([store.exportFile()], { type: 'application/json' }))
		const a = document.createElement('a')
		a.href = url
		a.download = 'seed.json'
		a.click()
		setTimeout(() => URL.revokeObjectURL(url), 1000)
	}
	function resetData() {
		settingsOpen = false
		const before = store.reset()
		section = []
		toaster.success('Reset to sample data', { action: { label: 'Undo', undo: true, onClick: () => store.restore(before) } })
	}

	// Headings.
	function setHeadings(show: boolean) {
		headingsPicked = true
		headingsOpen = show
	}
	async function jump(i: number) {
		if (phone) show('page')
		await tick()
		requestAnimationFrame(() => editor?.reveal({ block: heads[i].at }))
	}
	function drill(i: number) {
		section = i < 0 ? [] : pathTo(i)
		if (phone) show('page')
	}

	// Every command, once: the keys, the palette, the menus and the buttons run these.
	const commands = new ActionRegistry().register(
		{ id: 'app.palette', label: 'Search commands', group: 'App', keys: ['Mod+K'], hidden: true, inFields: true, run: () => (paletteOpen = !paletteOpen) },
		{ id: 'note.new', label: 'New Note', group: 'Notes', icon: 'lucide:file-plus', keys: ['Mod+Alt+N'], inFields: true, enabled: () => !!store.folder, run: () => void newNote() },
		{
			id: 'note.open',
			label: 'Open Note…',
			group: 'Notes',
			icon: 'lucide:file-text',
			aliases: ['search notes', 'find note', 'go to note'],
			page: (): Item[] =>
				[...store.notes]
					.sort((a, b) => (a.edited < b.edited ? 1 : -1))
					.map((n) => ({ id: n.id, label: n.title || 'Untitled', icon: 'lucide:file-text', hint: nameOf(store.folders.find((f) => f.id === n.folder)), current: n.id === store.note, run: () => goToNote(n.id) })),
			run: () => (paletteAt = 'note.open'),
		},
		{
			id: 'note.move',
			label: 'Move to…',
			group: 'Notes',
			icon: 'lucide:folder-input',
			aliases: ['move note'],
			enabled: () => !!note && store.folders.length > 1,
			page: (): Item[] => allFolders.filter((f) => f.id !== note?.folder).map((f) => ({ id: f.id, label: nameOf(f), icon: plainIcon(f), hue: hueFor(f), hint: placeOf(f), run: () => note && moveNote(note.id, f) })),
			pageSearched: false,
			run: () => (paletteAt = 'note.move'),
		},
		{ id: 'note.delete', label: 'Delete Note', group: 'Notes', icon: 'lucide:trash-2', noRecent: true, enabled: () => !!note, run: () => note && deleteNote(note.id) },
		{
			id: 'tab.new',
			label: 'Open in New Tab…',
			group: 'Tabs',
			icon: 'lucide:arrow-up-right',
			aliases: ['new tab', 'open note in new tab'],
			enabled: () => !phone,
			page: (): Item[] =>
				[...store.notes]
					.sort((a, b) => (a.edited < b.edited ? 1 : -1))
					.map((n) => ({ id: n.id, label: n.title || 'Untitled', icon: 'lucide:file-text', hint: nameOf(store.folders.find((f) => f.id === n.folder)), run: () => openInNewTab(n.id) })),
			pageSearched: false,
			run: () => (paletteAt = 'tab.new'),
		},
		{ id: 'tab.close', label: 'Close Tab', group: 'Tabs', icon: 'lucide:x', enabled: () => !phone && !!tabs.active, run: () => tabs.active && closeTabs([tabs.active]) },
		{
			id: 'mode.focus',
			label: 'Focus Mode',
			labelNow: () => (writingModes.focus ? 'Exit Focus Mode' : 'Focus Mode'),
			group: 'Writing',
			icon: 'lucide:scan',
			keys: [MODE_KEYS.focus],
			inFields: true,
			run: () => setMode('focus', !writingModes.focus),
		},
		{
			id: 'mode.hemingway',
			label: 'Hemingway Mode',
			labelNow: () => (hemingwayOn ? 'Turn Off Hemingway Mode' : 'Hemingway Mode'),
			group: 'Writing',
			icon: 'lucide:feather',
			keys: [MODE_KEYS.hemingway],
			inFields: true,
			enabled: () => !!note,
			run: () => setMode('hemingway', !hemingwayOn),
		},
		{
			id: 'mode.paper',
			label: 'Paper Mode',
			labelNow: () => (paperOn ? 'Turn Off Paper Mode' : 'Paper Mode'),
			group: 'Writing',
			icon: 'lucide:file-text',
			keys: [MODE_KEYS.paper],
			inFields: true,
			enabled: () => !!note,
			run: () => setMode('paper', !paperOn),
		},
		{ id: 'folder.new', label: 'New Folder', group: 'Folders', icon: 'lucide:folder-plus', keys: ['Mod+Alt+Shift+N'], inFields: true, run: () => newFolder() },
		{ id: 'folder.newSub', label: 'New Subfolder', group: 'Folders', icon: 'lucide:folder-plus', enabled: () => !!folder, run: () => folder && newFolder(folder.id) },
		{ id: 'folder.icon', label: 'Change Folder Icon', group: 'Folders', icon: 'lucide:smile', aliases: ['folder color', 'icon'], enabled: () => !!folder, run: () => folder && changeIcon(folder.id) },
		{
			id: 'folder.go',
			label: 'Go to Folder…',
			group: 'Folders',
			icon: 'lucide:folder',
			aliases: ['open folder'],
			page: (): Item[] => allFolders.map((f) => ({ id: f.id, label: nameOf(f), icon: plainIcon(f), hue: hueFor(f), hint: placeOf(f), current: f.id === store.folder, run: () => goToFolder(f.id) })),
			run: () => (paletteAt = 'folder.go'),
		},
		{ id: 'folder.rename', label: 'Rename Folder', group: 'Folders', icon: 'lucide:pencil', enabled: () => !!folder, run: () => folder && ((renaming = folder.id), phone ? (pushed = false) : openSidebar()) },
		{ id: 'folder.delete', label: 'Delete Folder', group: 'Folders', icon: 'lucide:trash-2', noRecent: true, enabled: () => !!folder, run: () => folder && deleteFolder(folder.id) },
		{
			id: 'view.headings',
			label: 'Show or Hide Headings',
			labelNow: () => ((phone ? screen === 'headings' : headingsOpen) ? 'Hide Headings' : 'Show Headings'),
			group: 'View',
			icon: 'lucide:panel-right',
			keys: ['Mod+Shift+\\'],
			inFields: true,
			run: () => (phone ? (screen = screen === 'headings' ? 'page' : 'headings') : setHeadings(!headingsOpen)),
		},
		{
			id: 'view.sidebar',
			label: 'Collapse or Expand Sidebar',
			labelNow: () => (sidebarMode === 'open' ? 'Collapse Sidebar' : 'Expand Sidebar'),
			group: 'View',
			icon: 'lucide:panel-left',
			keys: ['Mod+\\'],
			inFields: true,
			enabled: () => !phone,
			// From the editor alone, it brings back the notes list and the sidebar as they were.
			run: () => (layout === 1 ? showNotes() : setLayout(layout === 3 ? 2 : 3)),
		},
		{
			id: 'view.notes',
			label: 'Show or Hide Notes List',
			labelNow: () => (notesOpen ? 'Hide Notes List' : 'Show Notes List'),
			group: 'View',
			icon: 'lucide:panel-left',
			keys: ['Mod+Alt+\\'],
			inFields: true,
			enabled: () => !phone,
			run: () => (notesOpen ? setLayout(1) : showNotes()),
		},
		{ id: 'view.layout3', label: 'Show Folders, Notes List and Editor', group: 'View', icon: 'lucide:columns-3', keys: [LAYOUT_KEYS[0]], inFields: true, enabled: () => !phone && layout !== 3, run: () => setLayout(3) },
		{ id: 'view.layout2', label: 'Show Notes List and Editor', group: 'View', icon: 'lucide:columns-2', keys: [LAYOUT_KEYS[1]], inFields: true, enabled: () => !phone && layout !== 2, run: () => setLayout(2) },
		{ id: 'view.layout1', label: 'Show Editor Only', group: 'View', icon: 'lucide:square', keys: [LAYOUT_KEYS[2]], inFields: true, enabled: () => !phone && layout !== 1, run: () => setLayout(1) },
		themeAction(theme, () => (paletteAt = 'theme.set')),
		{ id: 'app.settings', label: 'Settings', group: 'App', icon: 'lucide:settings', keys: ['Mod+,'], inFields: true, run: () => (settingsOpen = true) },
		...settingsActions(SETTINGS_PAGES, (id) => ((settingsPage = id), (settingsOpen = true))),
		{ id: 'data.export', label: 'Export data', group: 'App', icon: 'lucide:download', aliases: ['download', 'seed.json'], run: exportData },
		{ id: 'data.reset', label: 'Reset to sample data', group: 'App', icon: 'lucide:rotate-ccw', noRecent: true, run: resetData },
	)

	const mac = isMacOs()
	/** An action's tooltip: what it does now, and its shortcut as key caps. */
	function tip(id: string, text = commands.labelOf(id)): ShellTip {
		const key = commands.get(id)?.keys?.[0]
		return { text, keys: key ? bindingKeys(key, mac) : undefined }
	}
	const run =
		(id: string) =>
		(): void => {
			commands.run(id)
		}
	/** A phone's tab bar: home (the folders), then two actions that leave it the current tab. New makes a note in the folder used last. */
	const TABS: TabBarItem[] = [
		{ id: 'home', label: 'Home', icon: 'lucide:house' },
		{ id: 'search', label: 'Search', icon: 'lucide:search', onclick: run('app.palette'), testid: 'notes-search' },
		{
			id: 'new',
			label: 'New',
			icon: 'lucide:file-plus',
			onclick: () => {
				if (!store.folder && allFolders[0]) store.pickFolder(allFolders[0].id)
				void newNote()
			},
			testid: 'notes-tab-new',
		},
	]

	// workaround: ActionRegistry has no element to scope its keys to, so the demo routes them itself.
	// The demo sits on a page, so its shortcuts are its own: they run for keys pressed inside it
	// (the root's onkeydown below, which popups portaled into the shell reach too), or on the bare
	// page right after a click or a focus inside it. Never for keys meant for the page around it.
	let mine = false
	$effect(() => {
		const el = root
		if (!el) return
		const touched = (e: Event) => (mine = el.contains(e.target as Node))
		const pageKey = (e: KeyboardEvent) => {
			if (mine && (e.target === document.body || e.target === document.documentElement)) demoKey(e)
		}
		window.addEventListener('pointerdown', touched, true)
		window.addEventListener('focusin', touched, true)
		window.addEventListener('keydown', pageKey)
		return () => {
			window.removeEventListener('pointerdown', touched, true)
			window.removeEventListener('focusin', touched, true)
			window.removeEventListener('keydown', pageKey)
		}
	})

	// The picker's icons come from the site's own copy of Lucide (its own chunk, loaded when the
	// picker first shows), so searching doesn't depend on a third-party API.
	setIconSources([
		recentIcons,
		lucideIcons(
			() => import('@iconify-json/lucide/icons.json'),
			() => import('@iconify-json/lucide/info.json'),
		),
		emoji(),
	])
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="relative flex min-h-0 min-w-0 flex-1" bind:this={root} bind:clientWidth={width} onkeydown={demoKey} data-notes-demo>
	<DesktopShell embedded stack={BREAKPOINTS.phone} bind:pushed>
		{#snippet sidebar()}
			{#if width}
				<Sidebar title="Notes" bind:mode={sidebarMode} bind:width={sidebarWidth} flyout={false} minWidth={160} maxWidth={320} footer={sidebarFoot}>{@render nav()}</Sidebar>
			{/if}
		{/snippet}
		{#snippet tabBar()}
			<TabBar items={TABS} bind:value={tab} />
		{/snippet}
		{#snippet overlay()}
			<CommandPalette container={root} bind:open={paletteOpen} bind:at={paletteAt} actions={commands} hues={groupHue} placeholder="Search commands and notes" remember="parasolui-site:notes-palette" screen={phone} />
			<Settings bind:open={settingsOpen} bind:page={settingsPage} headings={headingsOpen} {phone} onheadings={setHeadings} onexport={exportData} onreset={resetData} />
			<Toaster {toaster} hotkeysWithin={root} />
		{/snippet}
		<div class="notes-row relative flex min-h-0 min-w-0 flex-1">
			{#if !width}
				<!-- Not measured yet: nothing, rather than the wrong layout for a frame. -->
			{:else if phone}
				<div class="flex min-h-0 min-w-0 flex-1 flex-col">
					{#if screen === 'notes'}
						{@render notesPane()}
					{:else if screen === 'page'}
						{@render pagePane()}
					{:else}
						{@render headingsPane()}
					{/if}
				</div>
			{:else}
				<DockPane side="start" bind:open={notesOpen} defaultSize={248} min={200} max={400} room={320} label="Notes width">
					{@render notesPane()}
				</DockPane>
				<div class="flex min-h-0 min-w-0 flex-1 flex-col">
					{#if tabs.tabs.length > 1 && tabs.active && !writingModes.focus}
						<!-- One tab needs no bar: the note's own bar is the top bar then. -->
						<div class="notes-tabs">
							<DocTabs id="notes-tabs" items={tabItems} bind:value={() => tabs.active ?? '', pickTab} label="Open notes" onclose={closeTabs} onmove={(id, at) => tabs.move(id, at)} testid="notes-tabs" />
						</div>
					{/if}
					{@render pagePane()}
				</div>
				<DockPane side="end" bind:open={headingsOpen} defaultSize={200} min={150} max={320} room={320} label="Headings width">
					{@render headingsPane()}
				</DockPane>
			{/if}
		</div>
	</DesktopShell>
</div>

{#snippet back(label: string, to: Screen)}
	<Button variant="ghost" size="icon-sm" aria-label="Back to {label}" onclick={() => (screen = to)} {@attach shellTooltip(`Back to ${label}`)}>
		<ParasolIcon name="lucide:chevron-left" class="size-5" />
	</Button>
{/snippet}

<!-- One folder's row, and the folders inside it under it (shown while it's open). -->
{#snippet folderTree(f: Folder)}
	{#if renaming === f.id}
		<li>
			<InlineEdit editing value={f.name} label="Folder name" placeholder="New Folder" fieldClass="m-0 h-7 w-full px-2 py-0" oncommit={(text) => renamed(f.id, text)} oncancel={() => renamed(f.id, null)} data-testid="notes-folder-rename" />
		</li>
	{:else}
		{@const kids = store.foldersIn(f.id)}
		<ContextMenu.Trigger value={f.id}>
			{#snippet child({ props })}
				{@const row = {
					...props,
					icon: iconFor(f),
					label: nameOf(f),
					count: counts[f.id] ?? 0,
					active: store.folder === f.id,
					class: 'notes-folder-row',
					style: tileStyle(f),
					onclick: (e: MouseEvent) => pickFolder(f.id, e.detail === 0),
					onkeydown: (e: KeyboardEvent) => (props.onkeydown(e), folderKeys(e, f)),
					'data-tree-node': f.id,
					'data-testid': 'notes-folder',
				}}
				{#if kids.length}
					<SidebarItem {...row} bind:expanded={() => !!f.open, (v) => store.setOpen(f.id, v)}>
						{#snippet menu()}<ContextMenu.Grip label="Folder menu" icon="lucide:ellipsis" value={f.id} />{/snippet}
						{#each kids as k (k.id)}{@render folderTree(k)}{/each}
					</SidebarItem>
				{:else}
					<SidebarItem {...row}>
						{#snippet menu()}<ContextMenu.Grip label="Folder menu" icon="lucide:ellipsis" value={f.id} />{/snippet}
					</SidebarItem>
				{/if}
			{/snippet}
		</ContextMenu.Trigger>
	{/if}
{/snippet}

<!-- The sidebar's rows: the folders, as a tree, with New Folder beside their heading. The same on a phone, where they are the stack's home. -->
{#snippet nav()}
	<ContextMenu.Root bind:value={folderMenuFor}>
		{@const target = store.folders.find((f) => f.id === folderMenuFor)}
		<div class="notes-folders">
			<SidebarSection label="Folders">
				{#each store.foldersIn(null) as f (f.id)}{@render folderTree(f)}{/each}
			</SidebarSection>
			<!-- In line with the heading, shown while the section is pointed at or holds focus (Notion's "Add a page"). -->
			{#if sidebarMode === 'open' || phone}<Button variant="ghost" size="icon-xs" class="notes-section-add" aria-label="New Folder" onclick={run('folder.new')} data-testid="notes-new-folder" {@attach shellTooltip(tip('folder.new'))}>
				<ParasolIcon name="lucide:folder-plus" class="size-3.5" />
			</Button>{/if}
		</div>
		<ContextMenu.Content class="min-w-48" data-testid="notes-folder-menu">
			<ContextMenu.Item disabled={!target} onSelect={() => target && (renaming = target.id)}><ParasolIcon name="lucide:pencil" />Rename<ContextMenu.Shortcut keys="F2" /></ContextMenu.Item>
			<ContextMenu.Item disabled={!target} onSelect={() => target && changeIcon(target.id)} data-testid="notes-folder-change-icon"><ParasolIcon name="lucide:smile" />Change Icon</ContextMenu.Item>
			<ContextMenu.Item disabled={!target} onSelect={() => target && newFolder(target.id)} data-testid="notes-folder-new-sub"><ParasolIcon name="lucide:folder-plus" />New Subfolder</ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item disabled={!target} onSelect={() => target && deleteFolder(target.id)}><ParasolIcon name="lucide:trash-2" />Delete</ContextMenu.Item>
		</ContextMenu.Content>
	</ContextMenu.Root>
	<!-- Change Icon from a folder's menu: the picker beside its row. -->
	<Popover.Root bind:open={() => !!picking, (v) => !v && (pickingFor = null)}>
		<Popover.Content customAnchor={pickingFor ? folderRow(pickingFor) : null} side="right" align="start" class="h-[min(26rem,70vh)] w-[min(24rem,calc(100vw-1rem))] p-0" trapFocus={false} onOpenAutoFocus={pickerFocus} aria-label="Change the folder icon" data-testid="notes-icon-picker">
			{#if picking}
				<IconPicker value={iconFor(picking)} label="Folder icon" onpick={(icon) => pickedIcon(icon)} onremove={() => pickedIcon(null)} />
			{/if}
		</Popover.Content>
	</Popover.Root>
{/snippet}

<!-- The sidebar's foot: the command palette, Settings and the theme, as a desktop app's. -->
{#snippet sidebarFoot()}
	<SidebarSection>
		{#if !phone}
			<!-- On a phone, Search is the tab bar's. -->
			<SidebarItem icon="lucide:search" label="Search" title={tip('app.palette', 'Search commands and notes')} onclick={run('app.palette')} data-testid="notes-search" />
		{/if}
		<SidebarItem icon="lucide:settings" label="Settings" title={tip('app.settings')} push={false} onclick={run('app.settings')} data-testid="notes-settings" />
		{#if !phone}
			<!-- On a phone the theme is in Settings › Appearance: a full-width home has no room beside it for a popover. -->
			<ThemeMenu {theme} side="right" align="end">
				{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" data-testid="notes-theme" />{/snippet}
			</ThemeMenu>
		{/if}
	</SidebarSection>
{/snippet}

<!-- A note's rows, in its right-click menu and the page's ⋯ menu (a ContextMenu's rows are the DropdownMenu's). -->
{#snippet noteMenuItems(n: Note)}
	{#if !phone}
		<DropdownMenu.Item onSelect={() => openInNewTab(n.id)} data-testid="notes-open-new-tab"><ParasolIcon name="lucide:arrow-up-right" />Open in New Tab</DropdownMenu.Item>
		<DropdownMenu.Separator />
	{/if}
	<DropdownMenu.Sub>
		<DropdownMenu.SubTrigger disabled={store.folders.length < 2}><ParasolIcon name="lucide:folder-input" />Move to</DropdownMenu.SubTrigger>
		<DropdownMenu.SubContent class="min-w-40">
			{#each allFolders.filter((f) => f.id !== n.folder) as f (f.id)}
				<DropdownMenu.Item onSelect={() => moveNote(n.id, f)}><Icon value={tiledIcon(f)} /><DropdownMenu.ItemText text={nameOf(f)} /></DropdownMenu.Item>
			{/each}
		</DropdownMenu.SubContent>
	</DropdownMenu.Sub>
	<DropdownMenu.Item onSelect={() => deleteNote(n.id)}><ParasolIcon name="lucide:trash-2" />Delete</DropdownMenu.Item>
{/snippet}

{#snippet notesPane()}
	<section class="flex h-full min-h-0 min-w-0 flex-1 flex-col" aria-label="Notes">
		<ListHeader title={folder?.name || 'Notes'} count={folder ? String(notes.length) : undefined} sidebarToggle={phone}>
			{#snippet leading()}
				{#if folder}
					<span class="notes-header-icon" style={tileStyle(folder)}>
						<EditableIcon value={iconFor(folder)} bind:open={headerIconOpen} label="Folder icon" tip="Change Icon" onchange={(icon) => folder && store.setIcon(folder.id, icon)} data-testid="notes-header-icon" />
					</span>
				{/if}
			{/snippet}
			{#snippet actions()}
				<Button variant="ghost" size="icon-sm" aria-label="New Note" disabled={!folder} onclick={run('note.new')} data-testid="notes-new-note" {@attach shellTooltip(tip('note.new'))}>
					<ParasolIcon name="lucide:file-plus" class="size-4" />
				</Button>
			{/snippet}
		</ListHeader>
		<ContextMenu.Root bind:value={noteMenuFor}>
			{@const target = store.notes.find((n) => n.id === noteMenuFor)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="flex min-h-0 flex-1 flex-col" onkeydowncapture={enterKey} onkeydown={noteKeys}>
					<ListPane bind:this={noteList} items={notes} key={(n) => n.id} bind:selected={() => store.note, (id) => (store.note = id)} label="Notes" rowHeight="3.5rem" autoSelect={!phone && tabs.tabs.length > 0} onopen={() => openNote()}>
						{#snippet row(n)}
							<ContextMenu.Trigger value={n.id}>
								{#snippet child({ props })}
									<div {...props} class="flex h-full w-full min-w-0 flex-1 items-center" onclick={(e) => newTabClick(e, n.id)} onauxclick={(e) => newTabClick(e, n.id)} data-testid="notes-note">
										<ListRow title={n.title || 'Untitled'} meta={shortDate(n.edited)}>
											{#snippet sub()}<span class="notes-snippet">{snippet(n.doc) || 'No additional text'}</span>{/snippet}
										</ListRow>
									</div>
								{/snippet}
							</ContextMenu.Trigger>
						{/snippet}
						{#snippet empty()}
							<EmptyState icon="lucide:file-text" title={folder ? 'No notes' : 'No folder'} />
						{/snippet}
					</ListPane>
				</div>
				<ContextMenu.Content class="min-w-40">
					{#if target}{@render noteMenuItems(target)}{/if}
				</ContextMenu.Content>
		</ContextMenu.Root>
	</section>
{/snippet}

{#snippet pageBar()}
	{#if !phone && !writingModes.focus}
		<!-- Always here, the one left-pane control in this bar: the sidebar's own is in the sidebar. -->
		<Button variant="ghost" size="icon-sm" aria-label={commands.labelOf('view.notes')} onclick={run('view.notes')} data-testid="notes-list-toggle" {@attach shellTooltip(tip('view.notes'))}>
			<ParasolIcon name="lucide:panel-left" class="size-4" />
		</Button>
	{/if}
	{#if phone}{@render back(folder?.name || 'Notes', 'notes')}{/if}
	<div class="notes-crumbs">
		{#if note}<Breadcrumbs items={crumbs} onnavigate={crumbTo} label="Note's place" testid="notes-crumbs" />{/if}
	</div>
	<FocusExitButton shortcut={MODE_KEYS.focus} />
	{#if phone}
		<Button variant="ghost" size="icon-sm" aria-label="Headings" onclick={run('view.headings')} {@attach shellTooltip('Headings')}>
			<ParasolIcon name="lucide:list" class="size-4" />
		</Button>
	{/if}
	{#if note}
		{@const n = note}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="icon-sm" aria-label="Note menu" data-testid="notes-note-menu" {@attach shellTooltip('Note menu')}>
						<ParasolIcon name="lucide:ellipsis" class="size-4" />
					</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-56">
				<DropdownMenu.CheckboxItem bind:checked={() => writingModes.focus, (v) => setMode('focus', v)} data-testid="notes-mode-focus">
					<ParasolIcon name="lucide:scan" />Focus Mode<DropdownMenu.Shortcut keys={bindingKeys(MODE_KEYS.focus, mac)} />
				</DropdownMenu.CheckboxItem>
				<DropdownMenu.CheckboxItem bind:checked={() => hemingwayOn, (v) => setMode('hemingway', v)} data-testid="notes-mode-hemingway">
					<ParasolIcon name="lucide:feather" />Hemingway Mode<DropdownMenu.Shortcut keys={bindingKeys(MODE_KEYS.hemingway, mac)} />
				</DropdownMenu.CheckboxItem>
				<DropdownMenu.CheckboxItem bind:checked={() => paperOn, (v) => setMode('paper', v)} data-testid="notes-mode-paper">
					<ParasolIcon name="lucide:file-text" />Paper Mode<DropdownMenu.Shortcut keys={bindingKeys(MODE_KEYS.paper, mac)} />
				</DropdownMenu.CheckboxItem>
				<DropdownMenu.Separator />
				{@render noteMenuItems(n)}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}
	<!-- Rightmost, where the pane's own Hide button sits while it's open. -->
	{#if !phone && !headingsOpen && !writingModes.focus}
		<Button variant="ghost" size="icon-sm" aria-label="Show Headings" onclick={run('view.headings')} data-testid="notes-headings-open" {@attach shellTooltip(tip('view.headings'))}>
			<ParasolIcon name="lucide:panel-right" class="size-4" />
		</Button>
	{/if}
{/snippet}

{#snippet pagePane()}
	{#if NotePage}
		<NotePage {note} bar={pageBar} paper={paperOn} focus={writingModes.focus} hemingway={hemingwayOn} {section} onsection={(p: SectionStep[]) => (section = p)} onready={(e: PageEditorHandle) => (editor = e)} />
	{:else}
		<div class="notes-loading" aria-busy="true">
			<Skeleton class="h-8 w-2/3" />
			<Skeleton class="h-4 w-full" />
			<Skeleton class="h-4 w-5/6" />
		</div>
	{/if}
{/snippet}

{#snippet headingsPane()}
	<section class="flex h-full min-h-0 min-w-0 flex-1 flex-col" aria-label="Headings">
		<div class="notes-pane-bar">
			{#if phone}{@render back('Note', 'page')}{/if}
			<!-- The pane's one tab, as a writing app's side pane: its icon, chosen. -->
			<Tabs value="headings">
				<TabsList aria-label="Side pane">
					<!-- workaround: PaneTab has no icon-only form, so the trigger is sized to the bar's icon buttons. -->
					<TabsTrigger value="headings" class="size-7 flex-none px-0" aria-label="Headings" data-testid="notes-headings-tab" {@attach shellTooltip('Headings')}>
						<ParasolIcon name="lucide:list" class="size-4" />
					</TabsTrigger>
				</TabsList>
			</Tabs>
			<span class="flex-1"></span>
			{#if !phone}
				<Button variant="ghost" size="icon-sm" aria-label="Hide Headings" onclick={run('view.headings')} data-testid="notes-headings-close" {@attach shellTooltip(tip('view.headings'))}>
					<ParasolIcon name="lucide:panel-right" class="size-4" />
				</Button>
			{/if}
		</div>
		<div class="notes-outline parasol-scroll-inset" data-testid="notes-headings">
			<PageOutline headings={heads} active={shownSection} onjump={jump} ondrill={drill} empty="Headings in this note show here." />
		</div>
	</section>
{/snippet}

<style>
	.notes-snippet {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
	/* workaround: the kit has no pane-bar part (ListHeader needs a title), so the demo draws its bars. */
	/* A pane's bar, the height of the list's header beside it. */
	.notes-pane-bar {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-2);
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding-inline: var(--parasol-inset);
		box-shadow: inset 0 -1px 0 var(--border-subtle);
	}
	.notes-tabs {
		display: flex;
		flex: none;
		min-width: 0;
		align-items: center;
		height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding-inline: var(--parasol-space-2);
		box-shadow: inset 0 -1px 0 var(--border-subtle);
	}
	.notes-crumbs {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
	}
	/* workaround: the kit has no icon tile outside the palette, so this draws one on its icon's classes. */
	/* A folder's icon on a tile of its color's tint, in the hue's text color (the command palette's
	   tiles, which hold 4.5:1 in every theme). The row keeps its 1rem icon box; the tile is drawn round
	   it, so labels line up with the rows that have none. An emoji or an image has no tile. */
	:global([data-notes-demo] .notes-folder-row > .parasol-sidebar-icon[data-icon-type='icon']),
	.notes-header-icon :global(.parasol-icon-value[data-icon-type='icon']) {
		/* The icon at its full 1rem, the tile 0.25rem round it: the palette tile's size and corner. */
		border-radius: var(--parasol-radius-2);
		background: var(--notes-tile);
		color: var(--notes-tile-ink);
		box-shadow: 0 0 0 var(--parasol-space-1) var(--notes-tile);
	}
	:global([data-notes-demo] .notes-folder-row > .parasol-sidebar-icon[data-icon-type='icon']) {
		margin-inline: var(--parasol-space-1);
	}
	/* workaround: EditableIcon can't be given its shape, so its fill hides under the tile. */
	/* The header's icon is a button exactly the icon's size, so its own hover fill sits under the
	   tile; pointed at or focused, the tile itself deepens: one shape. */
	.notes-header-icon {
		display: flex;
		flex: none;
		align-items: center;
		padding-inline: var(--parasol-space-1);
	}
	.notes-header-icon :global(.parasol-editable-icon:is(:hover, :focus-visible, [aria-expanded='true']) .parasol-icon-value[data-icon-type='icon']) {
		--notes-tile-hover: color-mix(in oklch, var(--notes-tile), var(--notes-tile-ink) 18%);
		background: var(--notes-tile-hover);
		box-shadow: 0 0 0 var(--parasol-space-1) var(--notes-tile-hover);
	}
	/* workaround: SidebarSection has no actions slot, so New Folder is placed over its heading. */
	/* New Folder sits on the Folders heading's line, at the end. */
	.notes-folders {
		position: relative;
	}
	.notes-folders > :global(.notes-section-add) {
		position: absolute;
		inset-block-start: 0;
		inset-inline-end: var(--parasol-space-1);
		opacity: 0;
	}
	/* What pointing at the section shows, focus in it shows too; on touch it always shows. */
	.notes-folders:hover > :global(.notes-section-add),
	.notes-folders:focus-within > :global(.notes-section-add) {
		opacity: 1;
	}
	@media (hover: none) {
		.notes-folders > :global(.notes-section-add) {
			opacity: 1;
		}
	}
	.notes-outline {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		scrollbar-gutter: stable;
		padding: var(--parasol-space-2) var(--parasol-space-1) var(--parasol-space-2) var(--parasol-space-2);
	}
	.notes-loading {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		padding: var(--parasol-space-12) var(--parasol-space-8);
	}
</style>
