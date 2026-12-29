<!--
  Notes: a plain note-taking app built on the kit. The sidebar lists the folders (with Search
  over them, and Settings and Theme at its foot), then the notes in the picked folder (newest first), the open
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
		BarButton,
		CommandPalette,
		DesktopShell,
		DockPane,
		EmptyState,
		ListHeader,
		ListPane,
		ListRow,
		BulkActionBar,
		Sidebar,
		SidebarItem,
		SidebarSection,
		Skeleton,
		TabBar,
		type TabBarItem,
		shellTooltip,
		treeKeyTarget,
		type ShellTip,
		type SidebarMode,
		type SidebarButton,
		paneEnd,
	} from '@parasolui/ui/desktop'
	import { barEdges } from '@parasolui/ui/toolbar'
	import { ActionRegistry, bindingKeys, matchesKey, type Item } from '@parasolui/ui/actions'
	import { isMacOs } from '@parasolui/ui/shortcut-keys'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import { CellValue, PageOutline, PageProperties, fieldIcon } from '@parasolui/views'
	import { Breadcrumbs, type Crumb } from '@parasolui/ui/desktop'
	import { DocTabs, PaneTabs, TabPanel, TabSet, type DocTab, type PaneTab } from '@parasolui/ui/tab-strip'
	import { TagPicker } from '@parasolui/ui/tag-picker'
	import { persisted } from '@parasolui/ui/persisted'
	import { FocusExitButton, focusWindow, writingModes } from '@parasolui/ui/writing'
	import { EditableIcon, Icon, IconPicker } from '@parasolui/ui/icon-picker'
	import { emoji, lucideIcons, recentIcons, setIconSources } from '@parasolui/ui/icon-value'
	import type { IconValue } from '@parasolui/ui/icon-value'
	import * as Popover from '@parasolui/ui/popover'
	import type { Hue } from '@parasolui/tokens/hues'
	import { paletteHue } from '../shared/palette-hues'
	import { headingsOf, shortDate, snippet, store, type Folder, type Note, type Tag } from './store.svelte'
	import { noteTags } from './tags.svelte'
	import { paperMode, pickDesk } from './paper'
	import Settings, { SETTINGS_PAGES } from './Settings.svelte'
	import { FoldedSections } from '../shared/folded.svelte'
	import SidebarFoot from '../shared/SidebarFoot.svelte'
	import SidebarSearch from '../shared/SidebarSearch.svelte'
	import { PERSONAL } from '../shared/workspace'
	import { DemoChrome, SIDEBAR } from '../shared/chrome.svelte'
	import { lookRoot } from '../shared/appearance.svelte'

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
	let sidebarWidth = $state(SIDEBAR)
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
	/** Settings and the Theme menu, as every demo's sidebar foot opens them. */
	const chrome = new DemoChrome(SETTINGS_PAGES)

	// The editor loads after the panes.
	let NotePage = $state<Component<any> | null>(null)
	onMount(() => {
		void import('./NotePage.svelte').then((m) => (NotePage = m.default))
	})

	const folder = $derived(store.folders.find((f) => f.id === store.folder) ?? null)
	/** The tag whose notes the list shows, in place of the folder's. */
	const tag = $derived(store.tags.find((t) => t.id === store.tag) ?? null)
	const notes = $derived(store.shown())
	// The Tags property's source follows the store (a note added, Reset).
	$effect(() => noteTags.sync())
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
	// Tag icons: a hash by default, on a tile of the tag's own color (its chips' hue), as folders'.
	const TAG_ICON: IconValue = { type: 'icon', name: 'lucide:hash' }
	const tagIcon = (t: Tag | null | undefined): IconValue => t?.icon ?? TAG_ICON
	const tagHue = (t: Tag | null | undefined): Hue | undefined => {
		const i = tagIcon(t)
		return i.type === 'icon' ? (i.color ?? t?.hue ?? 'gray') : undefined
	}
	const tagTile = (t: Tag | null | undefined) => {
		const hue = tagHue(t)
		return hue ? `--notes-tile: var(--parasol-hue-${hue}-tint); --notes-tile-ink: var(--parasol-hue-${hue}-text)` : undefined
	}
	const tagCounts = $derived(Object.fromEntries(store.tags.map((t) => [t.id, store.notes.filter((n) => n.tags?.includes(t.id)).length])))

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
	/** The folder's or tag's row the picker is open beside. */
	let pickingFor = $state<string | null>(null)
	const picking = $derived(store.folders.find((f) => f.id === pickingFor) ?? null)
	const pickingTag = $derived(store.tags.find((t) => t.id === pickingFor) ?? null)
	/** Change Icon for a folder or a tag: the header's picker when it's the one the list shows, else one beside its row. */
	function changeIcon(id: string) {
		const shownNow = store.tag ? id === store.tag : id === store.folder
		if (shownNow && !phone) {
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
		if (id && pickingTag) store.setTagIcon(id, icon)
		else if (id) store.setIcon(id, icon)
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
		if (!(store.tag && n.tags?.includes(store.tag))) store.pickFolder(n.folder)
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
	// On a phone on its side the list and the sidebar would leave a note 370px wide: it opens on the note
	// alone, and the first button in its bar shows both.
	let notesOpen = $state(!(typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (max-height: 30rem)').matches))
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

	const paperOn = $derived(!!note && (note.paper ?? writingModes.on(note.id, 'paper')))
	$effect.pre(() => {
		if (paperOn) pickDesk()
	})
	const hemingwayOn = $derived(!!note && writingModes.on(note.id, 'hemingway'))
	/**
	 * Plain Text Mode: the note's Markdown in a plain text editor (the kit's MarkdownSource) in place
	 * of the rich page. One setting for every note, kept in this browser, as Obsidian's Source mode is.
	 */
	const plainText = persisted<boolean>('parasolui-site:notes-plain-text', false, { valid: (v) => typeof v === 'boolean' })
	const plainOn = $derived(!!note && plainText.current)
	// workaround: the writing modes' default keys aren't exported, so they're repeated here.
	const MODE_KEYS = { focus: 'Mod+Shift+M', hemingway: 'Mod+Alt+E', paper: 'Mod+Alt+P', plain: 'Mod+Alt+S' }
	function setMode(mode: 'focus' | 'hemingway' | 'paper' | 'plain', on: boolean) {
		if (mode === 'focus') writingModes.focus = on
		else if (mode === 'plain') {
			// The rich page hands over what's still typed in it before it goes.
			if (on) editor?.flush()
			plainText.current = on
		} else if (note && mode === 'paper') void paperMode(note.id, on)
		else if (note) writingModes.set(note.id, mode, on)
	}

	// The open note's place: its folders from the top, then itself. On a phone itself alone: Back names the folder.
	const crumbs = $derived<Crumb[]>(note ? [...(phone ? [] : store.pathTo(note.folder)).map((f) => ({ id: f.id, label: nameOf(f), icon: tiledIcon(f) })), { id: note.id, label: note.title || 'Untitled', icon: 'lucide:file-text' }] : [])
	/** A breadcrumb's folder: picked in the sidebar, which shows (its parents open). Its own folder keeps the note. */
	function crumbTo(id: string) {
		if (id === note?.folder) fromTab()
		else store.pickFolder(id)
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
		void [store.version, store.folders, store.tags, store.notes, store.folder, store.tag, store.note]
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
	/** Shows a tag's notes. From the keys (↵, →) the keyboard goes on to them, side by side. */
	function pickTag(id: string, fromKeys = false) {
		store.pickTag(id)
		if (phone) show('notes')
		else if (fromKeys) void tick().then(() => noteList?.focus())
	}
	function tagKeys(e: KeyboardEvent, t: Tag) {
		if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
		const to = treeKeyTarget([...(root?.querySelectorAll<HTMLElement>('[data-tree-node]') ?? [])], e.currentTarget as HTMLElement, e.key)
		if (to) {
			e.preventDefault()
			to.focus()
			to.scrollIntoView({ block: 'nearest' })
		} else if (e.key === 'ArrowRight' && !phone) {
			e.preventDefault()
			pickTag(t.id, true)
		}
	}
	const hasKids = (f: Folder) => store.folders.some((x) => x.parent === f.id)
	/** Shows a tag's notes from anywhere (the palette). */
	function goToTag(id: string) {
		pickTag(id)
	}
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
	let tagMenuFor = $state<unknown>()

	const sections = new FoldedSections('notes')
	function renamed(id: string, text: string | null) {
		if (text) store.renameFolder(id, text)
		renaming = null
		void tick().then(() => folderRow(id)?.focus())
	}
	function newFolder(parent: string | null = null) {
		const f = store.addFolder('New Folder', parent)
		renaming = f.id
		// The name is typed in the sidebar, so its section is open: on a phone, the stack's home.
		sections.set('folders', true)
		if (phone) pushed = false
		else openSidebar()
	}
	function deleteFolder(id: string) {
		const done = store.deleteFolder(id)
		const also = [done.folders && (done.folders === 1 ? '1 folder' : `${done.folders} folders`), done.count && (done.count === 1 ? '1 note' : `${done.count} notes`)].filter(Boolean)
		toaster.success(`Deleted ${nameOf(done.folder)}${also.length ? ` and ${also.join(' and ')} inside` : ''}`, { action: { label: 'Undo', undo: true, onClick: done.undo } })
	}

	// A note's tags, from its row's placeholder: the chip picker beside it.
	let tagsFor = $state<string | null>(null)
	let tagsAt = $state<HTMLElement | null>(null)
	function pickTagsFor(e: MouseEvent, id: string) {
		// On a phone a tap on the row opens the note, which would take the list, and the picker with it, off the screen.
		if (phone) e.stopPropagation()
		const button = e.currentTarget as HTMLElement
		tagsAt = button.parentElement ?? button
		tagsFor = id
	}
	function closeTagsPicker() {
		tagsFor = null
		void tick().then(() => noteList?.focus())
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
		if (!(store.tag && n.tags?.includes(store.tag))) store.pickFolder(n.folder)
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
			folderRow(store.tag ?? store.folder)?.focus()
		} else if ((e.key === 'Backspace' || e.key === 'Delete') && picked.length) {
			e.preventDefault()
			deleteNotes(picked)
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
	/** The notes selected together in the list: ⇧-click, ⌥-click (⌘-click opens a tab), ⇧↓ or ⌘A. */
	let picked = $state<string[]>([])
	function deleteNotes(ids: string[]) {
		const done = store.deleteNotes(ids)
		toaster.success(`Deleted ${done.count} notes`, { action: { label: 'Undo', undo: true, onClick: done.undo } })
		void tick().then(() => noteList?.focus())
	}
	function moveNotes(ids: string[], to: Folder) {
		const done = store.moveNotes(ids, to.id)
		toaster.success(`Moved ${done.count === 1 ? '1 note' : `${done.count} notes`} to ${nameOf(to)}`, { action: { label: 'Undo', undo: true, onClick: done.undo } })
		void tick().then(() => noteList?.focus())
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
		chrome.settingsOpen = false
		const before = store.reset()
		section = []
		toaster.success('Reset to sample data', { action: { label: 'Undo', undo: true, onClick: () => store.restore(before) } })
	}

	// The side pane: the note's headings, and its properties.
	const SIDE_TABS: PaneTab<'headings' | 'properties'>[] = [
		{ id: 'headings', label: 'Headings', icon: 'lucide:list' },
		{ id: 'properties', label: 'Properties', icon: 'lucide:info' },
	]
	let sideTab = $state<'headings' | 'properties'>('headings')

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
		{ id: 'note.new', label: 'New Note', group: 'Notes', icon: 'lucide:square-pen', keys: ['Mod+Alt+N'], inFields: true, enabled: () => !!store.folder, run: () => void newNote() },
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
		{
			id: 'note.bookmark',
			label: 'Bookmark',
			labelNow: () => (note?.bookmarked ? 'Remove Bookmark' : 'Bookmark'),
			group: 'Notes',
			icon: 'lucide:bookmark',
			enabled: () => !!note,
			run: () => note && store.mark(note.id, { bookmarked: !note.bookmarked }),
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
		{
			id: 'mode.plain',
			label: 'Plain Text Mode',
			labelNow: () => (plainOn ? 'Turn Off Plain Text Mode' : 'Plain Text Mode'),
			group: 'Writing',
			icon: 'lucide:code',
			aliases: ['markdown', 'source mode'],
			keys: [MODE_KEYS.plain],
			inFields: true,
			enabled: () => !!note,
			run: () => setMode('plain', !plainOn),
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
		{
			id: 'tag.go',
			label: 'Go to Tag…',
			group: 'Tags',
			icon: 'lucide:hash',
			aliases: ['filter by tag', 'tagged'],
			enabled: () => store.tags.length > 0,
			page: (): Item[] => store.tags.map((t) => ({ id: t.id, label: t.label, icon: 'lucide:hash', hue: t.hue, current: t.id === store.tag, run: () => goToTag(t.id) })),
			run: () => (paletteAt = 'tag.go'),
		},
		{ id: 'tag.icon', label: 'Change Tag Icon', group: 'Tags', icon: 'lucide:smile', aliases: ['tag color', 'icon'], enabled: () => !!tag, run: () => tag && changeIcon(tag.id) },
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
		...chrome.actions(() => (paletteAt = 'theme.set')),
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
	/** The sidebar header's button (Search is its first row, as in every demo); a phone has both in its tab bar. */
	const sideButtons: SidebarButton[] = $derived([
		{ icon: 'lucide:square-pen', label: 'New Note', keys: commands.get('note.new')?.keys?.[0], disabled: !store.folder, onclick: run('note.new'), testid: 'notes-sidebar-new' },
	])
	/** A phone's tab bar: home (the folders), then two actions that leave it the current tab. New makes a note in the folder used last. */
	const TABS: TabBarItem[] = [
		{ id: 'home', label: 'Home', icon: 'lucide:house' },
		{ id: 'search', label: 'Search', icon: 'lucide:search', onclick: run('app.palette'), testid: 'notes-search' },
		{
			id: 'new',
			label: 'New',
			icon: 'lucide:square-pen',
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
<div class="relative flex min-h-0 min-w-0 flex-1" bind:this={root} bind:clientWidth={width} onkeydown={demoKey} {@attach lookRoot} data-notes-demo>
	<DesktopShell embedded stack={BREAKPOINTS.phone} bind:pushed>
		{#snippet sidebar()}
			{#if width}
				<Sidebar title={phone ? 'Notes' : undefined} label="Folders and tags" toggleAt="start" buttons={phone ? undefined : sideButtons} bind:mode={sidebarMode} bind:width={sidebarWidth} flyout={false} minWidth={160} maxWidth={320} footer={sidebarFoot}>{@render nav()}</Sidebar>
			{/if}
		{/snippet}
		{#snippet tabBar()}
			<TabBar items={TABS} bind:value={tab} />
		{/snippet}
		{#snippet overlay()}
			<CommandPalette container={root} bind:open={paletteOpen} bind:at={paletteAt} actions={commands} hues={groupHue} placeholder="Search commands and notes" remember="parasolui-site:notes-palette" screen={phone || undefined} />
			<Settings {chrome} headings={headingsOpen} {phone} onheadings={setHeadings} onexport={exportData} onreset={resetData} />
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
	<Button variant="ghost" size="icon-sm" data-stack-back aria-label="Back to {label}" onclick={() => (screen = to)} {@attach shellTooltip(`Back to ${label}`)}>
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
					active: store.folder === f.id && !store.tag,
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

<!-- The sidebar's rows: the folders, as a tree, with New Folder at the end of their heading while it's pointed at. The same on a phone, where they are the stack's home. -->
{#snippet nav()}
	{#if !phone}
		<SidebarSection><SidebarSearch onsearch={run('app.palette')} text="Search commands and notes" testid="notes" /></SidebarSection>
	{/if}
	<ContextMenu.Root bind:value={folderMenuFor}>
		{@const target = store.folders.find((f) => f.id === folderMenuFor)}
		<SidebarSection label="Folders" bind:open={() => sections.open('folders'), (v) => sections.set('folders', v)}>
			{#snippet actions()}
				<Button variant="ghost" size="icon-xs" aria-label="New Folder" onclick={run('folder.new')} data-testid="notes-new-folder" {@attach shellTooltip(tip('folder.new'))}>
					<ParasolIcon name="lucide:plus" class="size-4" />
				</Button>
			{/snippet}
			{#each store.foldersIn(null) as f (f.id)}{@render folderTree(f)}{/each}
		</SidebarSection>
		<ContextMenu.Content class="min-w-48" data-testid="notes-folder-menu">
			<ContextMenu.Item disabled={!target} onSelect={() => target && (renaming = target.id)}><ParasolIcon name="lucide:pencil" />Rename<ContextMenu.Shortcut keys="F2" /></ContextMenu.Item>
			<ContextMenu.Item disabled={!target} onSelect={() => target && changeIcon(target.id)} data-testid="notes-folder-change-icon"><ParasolIcon name="lucide:smile" />Change Icon</ContextMenu.Item>
			<ContextMenu.Item disabled={!target} onSelect={() => target && newFolder(target.id)} data-testid="notes-folder-new-sub"><ParasolIcon name="lucide:folder-plus" />New Subfolder</ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item disabled={!target} onSelect={() => target && deleteFolder(target.id)}><ParasolIcon name="lucide:trash-2" />Delete</ContextMenu.Item>
		</ContextMenu.Content>
	</ContextMenu.Root>
	<!-- The tags, after the folders: each one's notes, wherever they're filed (Bear's and Apple Notes' tags). -->
	{#if store.tags.length}
		<ContextMenu.Root bind:value={tagMenuFor}>
			{@const target = store.tags.find((t) => t.id === tagMenuFor)}
			<SidebarSection label="Tags" bind:open={() => sections.open('tags'), (v) => sections.set('tags', v)}>
				{#each store.tags as t (t.id)}
					<ContextMenu.Trigger value={t.id}>
						{#snippet child({ props })}
							<SidebarItem
								{...props}
								icon={tagIcon(t)}
								label={t.label}
								count={tagCounts[t.id] ?? 0}
								active={store.tag === t.id}
								class="notes-folder-row"
								style={tagTile(t)}
								onclick={(e: MouseEvent) => pickTag(t.id, e.detail === 0)}
								onkeydown={(e: KeyboardEvent) => (props.onkeydown(e), tagKeys(e, t))}
								data-tree-node={t.id}
								data-testid="notes-tag"
							>
								{#snippet menu()}<ContextMenu.Grip label="Tag menu" icon="lucide:ellipsis" value={t.id} />{/snippet}
							</SidebarItem>
						{/snippet}
					</ContextMenu.Trigger>
				{/each}
			</SidebarSection>
			<ContextMenu.Content class="min-w-48" data-testid="notes-tag-menu">
				<ContextMenu.Item disabled={!target} onSelect={() => target && changeIcon(target.id)} data-testid="notes-tag-change-icon"><ParasolIcon name="lucide:smile" />Change Icon</ContextMenu.Item>
			</ContextMenu.Content>
		</ContextMenu.Root>
	{/if}
	<!-- Change Icon from a folder's or a tag's menu: the picker beside its row. -->
	<Popover.Root bind:open={() => !!(picking || pickingTag), (v) => !v && (pickingFor = null)}>
		<Popover.Content customAnchor={pickingFor ? folderRow(pickingFor) : null} side="right" align="start" class="h-[min(26rem,70vh)] w-[min(24rem,calc(100vw-1rem))] p-0" trapFocus={false} onOpenAutoFocus={pickerFocus} aria-label={pickingTag ? 'Change the tag icon' : 'Change the folder icon'} data-testid="notes-icon-picker">
			{#if picking}
				<IconPicker value={iconFor(picking)} label="Folder icon" onpick={(icon) => pickedIcon(icon)} onremove={() => pickedIcon(null)} />
			{:else if pickingTag}
				<IconPicker value={tagIcon(pickingTag)} label="Tag icon" onpick={(icon) => pickedIcon(icon)} onremove={() => pickedIcon(null)} />
			{/if}
		</Popover.Content>
	</Popover.Root>
{/snippet}

<!-- The sidebar's foot: Settings and the theme, as every demo's. -->
{#snippet sidebarFoot()}
	<SidebarFoot {chrome} {phone} testid="notes" workspace={PERSONAL} />
{/snippet}

<!-- A note's rows, in its right-click menu and the page's ⋯ menu (a ContextMenu's rows are the DropdownMenu's). -->
{#snippet noteMenuItems(n: Note)}
	{#if !phone}
		<DropdownMenu.Item onSelect={() => openInNewTab(n.id)} data-testid="notes-open-new-tab"><ParasolIcon name="lucide:arrow-up-right" />Open in New Tab</DropdownMenu.Item>
		<DropdownMenu.Separator />
	{:else}
		<!-- Beside a wide page's title, Bookmark is a button in the note's bar. -->
		<DropdownMenu.Item onSelect={() => store.mark(n.id, { bookmarked: !n.bookmarked })} data-testid="notes-menu-bookmark"><ParasolIcon name={n.bookmarked ? 'lucide:bookmark-check' : 'lucide:bookmark'} />{n.bookmarked ? 'Remove Bookmark' : 'Bookmark'}</DropdownMenu.Item>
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

<!-- The folders several notes can move to: all of them, less the one they're all in. -->
{#snippet moveManyItems(ids: string[])}
	{#each allFolders.filter((f) => !ids.every((id) => store.notes.find((n) => n.id === id)?.folder === f.id)) as f (f.id)}
		<DropdownMenu.Item onSelect={() => moveNotes(ids, f)}><Icon value={tiledIcon(f)} /><DropdownMenu.ItemText text={nameOf(f)} /></DropdownMenu.Item>
	{/each}
{/snippet}

{#snippet notesPane()}
	<section class="flex h-full min-h-0 min-w-0 flex-1 flex-col" aria-label="Notes">
		<ListHeader title={tag ? tag.label : folder?.name || 'Notes'} count={tag || folder ? String(notes.length) : undefined} sidebarToggle={phone}>
			{#snippet leading()}
				{#if tag}
					<span class="notes-header-icon" style={tagTile(tag)}>
						<EditableIcon value={tagIcon(tag)} bind:open={headerIconOpen} label="Tag icon" tip="Change Icon" onchange={(icon) => tag && store.setTagIcon(tag.id, icon)} data-testid="notes-header-icon" />
					</span>
				{:else if folder}
					<span class="notes-header-icon" style={tileStyle(folder)}>
						<EditableIcon value={iconFor(folder)} bind:open={headerIconOpen} label="Folder icon" tip="Change Icon" onchange={(icon) => folder && store.setIcon(folder.id, icon)} data-testid="notes-header-icon" />
					</span>
				{/if}
			{/snippet}
			{#snippet actions()}
				<!-- The open sidebar's header has it. -->
				{#if phone || sidebarMode !== 'open'}
					<Button variant="ghost" size="icon-sm" aria-label="New Note" disabled={!folder} onclick={run('note.new')} data-testid="notes-new-note" {@attach shellTooltip(tip('note.new'))}>
						<ParasolIcon name="lucide:square-pen" class="size-4" />
					</Button>
				{/if}
			{/snippet}
		</ListHeader>
		<ContextMenu.Root bind:value={noteMenuFor}>
			{@const target = store.notes.find((n) => n.id === noteMenuFor)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="flex min-h-0 flex-1 flex-col" onkeydowncapture={enterKey} onkeydown={noteKeys}>
					<ListPane bind:this={noteList} items={notes} key={(n) => n.id} bind:selected={() => store.note, (id) => (store.note = id)} multiple={!phone} bind:picked label="Notes" rowHeight="5rem" autoSelect={!phone && tabs.tabs.length > 0} onopen={() => openNote()}>
						{#snippet row(n)}
							<ContextMenu.Trigger value={n.id}>
								{#snippet child({ props })}
									<div {...props} class="flex h-full w-full min-w-0 flex-1 items-center" onclick={(e) => newTabClick(e, n.id)} onauxclick={(e) => newTabClick(e, n.id)} data-testid="notes-note">
										<ListRow title={n.title || 'Untitled'} meta={shortDate(n.edited)}>
											{#snippet sub()}
												<!-- Two lines under the title: the note's tags (or a placeholder that sets them), then its opening words. -->
												<span class="notes-sub">
													<span class="notes-tags">
														{#if n.tags?.length}
															<CellValue field={noteTags.field} value={n.tags} />
														{:else}
															<!-- Out of the tab order, as a list row's values are: the row is one stop (Tags in the Properties pane sets them from the keys). -->
															<Button variant="ghost" size="xs" class="notes-tags-placeholder" tabindex={-1} aria-label="Set Tags" onclick={(e: MouseEvent) => pickTagsFor(e, n.id)} data-testid="notes-tags-placeholder">
																<ParasolIcon name={fieldIcon(noteTags.field)} class="size-3.5 shrink-0" />Tags
															</Button>
														{/if}
													</span>
													<span class="notes-snippet">{snippet(n.doc) || 'No additional text'}</span>
												</span>
											{/snippet}
										</ListRow>
									</div>
								{/snippet}
							</ContextMenu.Trigger>
						{/snippet}
						{#snippet empty()}
							<EmptyState icon="lucide:file-text" title={tag || folder ? 'No notes' : 'No folder'} />
						{/snippet}
					</ListPane>
				</div>
				<ContextMenu.Content class="min-w-40">
					{#if target && picked.includes(target.id)}
						{@const ids = picked}
						<DropdownMenu.Sub>
							<DropdownMenu.SubTrigger disabled={store.folders.length < 2}><ParasolIcon name="lucide:folder-input" />Move to</DropdownMenu.SubTrigger>
							<DropdownMenu.SubContent class="min-w-40">{@render moveManyItems(ids)}</DropdownMenu.SubContent>
						</DropdownMenu.Sub>
						<DropdownMenu.Item onSelect={() => deleteNotes(ids)} data-testid="notes-menu-delete-many"><ParasolIcon name="lucide:trash-2" />Delete {ids.length} notes</DropdownMenu.Item>
					{:else if target}{@render noteMenuItems(target)}{/if}
				</ContextMenu.Content>
		</ContextMenu.Root>
		{#if picked.length > 1}
			<BulkActionBar count={picked.length} all={notes.length} label="Selected notes" selectAllTip="Select every note in this list" onclear={() => ((picked = []), noteList?.focus())} onselectall={() => (noteList?.selectAll(), noteList?.focus())} testid="notes-selection">
				{#snippet actions()}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}<BarButton {...props} icon="lucide:folder-input" label="Move to" disabled={store.folders.length < 2} data-testid="notes-selection-move" />{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end" class="min-w-40">{@render moveManyItems(picked)}</DropdownMenu.Content>
					</DropdownMenu.Root>
					<BarButton icon="lucide:trash-2" label="Delete {picked.length} notes" short="Delete" keys="⌫" onclick={() => deleteNotes(picked)} data-testid="notes-selection-delete" />
				{/snippet}
			</BulkActionBar>
		{/if}
		<!-- A row's Tags placeholder opens the views' chip picker under it. -->
		<Popover.Root bind:open={() => !!tagsFor, (v) => !v && (tagsFor = null)}>
			<Popover.Content customAnchor={tagsAt} side="bottom" align="start" class="w-64 p-0" aria-label="Tags" data-testid="notes-tags-picker">
				{#if tagsFor}
					{@const id = tagsFor}
					<TagPicker
						options={noteTags.field.options ?? []}
						value={store.notes.find((x) => x.id === id)?.tags ?? []}
						multiple
						label="Tags options"
						autofocus
						onchange={(ids) => noteTags.set(id, ids)}
						oncreate={(name) => noteTags.add(id, name)}
						onclose={(why) => why !== 'blur' && closeTagsPicker()}
					/>
				{/if}
			</Popover.Content>
		</Popover.Root>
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
	{#if note && !phone}
		{@const marked = !!note.bookmarked}
		<Button variant="ghost" size="icon-sm" class="notes-bookmark" aria-label={commands.labelOf('note.bookmark')} aria-pressed={marked} onclick={run('note.bookmark')} data-testid="notes-bookmark" {@attach shellTooltip(tip('note.bookmark'))}>
			<ParasolIcon name={marked ? 'lucide:bookmark-check' : 'lucide:bookmark'} class="size-4" />
		</Button>
	{/if}
	{#if writingModes.focus}
		<FocusExitButton shortcut={MODE_KEYS.focus} />
	{:else if note && !phone}
		<Button variant="ghost" size="icon-sm" aria-label="Focus Mode" onclick={() => setMode('focus', true)} data-testid="notes-focus" {@attach shellTooltip({ text: 'Focus Mode', keys: bindingKeys(MODE_KEYS.focus, mac) })}>
			<ParasolIcon name="lucide:scan" class="size-4" />
		</Button>
	{/if}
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
				<DropdownMenu.CheckboxItem bind:checked={() => plainOn, (v) => setMode('plain', v)} data-testid="notes-mode-plain">
					<ParasolIcon name="lucide:code" />Plain Text Mode<DropdownMenu.Shortcut keys={bindingKeys(MODE_KEYS.plain, mac)} />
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
		<NotePage {note} bar={pageBar} paper={paperOn} focus={writingModes.focus} hemingway={hemingwayOn} plain={plainOn} {section} onsection={(p: SectionStep[]) => (section = p)} onready={(e: PageEditorHandle) => (editor = e)} />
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
		<div class="notes-pane-bar" data-stack-bar {@attach barEdges()}>
			{#if phone}{@render back('Note', 'page')}{/if}
			<!-- The pane's tabs, as a writing app's side pane: an icon each, its name in the tooltip. -->
			<PaneTabs id="notes-side" items={SIDE_TABS} bind:value={sideTab} label="Side pane" icons="only" testid="notes-side-tabs" />
			{#if !phone}
				<Button variant="ghost" size="icon-sm" aria-label="Hide Headings" onclick={run('view.headings')} data-testid="notes-headings-close" {@attach shellTooltip(tip('view.headings'))}>
					<ParasolIcon name="lucide:panel-right" class="size-4" />
				</Button>
			{/if}
		</div>
		{#if sideTab === 'headings'}
			<TabPanel tabs="notes-side" value="headings" class="notes-outline parasol-scroll-inset" data-testid="notes-headings" {@attach paneEnd()}>
				<PageOutline headings={heads} active={shownSection} onjump={jump} ondrill={drill} empty="Headings in this note show here." />
			</TabPanel>
		{:else}
			<TabPanel tabs="notes-side" value="properties" class="notes-properties parasol-scroll-inset" data-testid="notes-properties" {@attach paneEnd()}>
				{#if note}
					<PageProperties vm={noteTags.vm} id={note.id} fields={[noteTags.field]} testid="notes-properties-list" />
				{:else}
					<EmptyState icon="lucide:file-text" title="No note selected" />
				{/if}
			</TabPanel>
		{/if}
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
	/* A pane's bar, the height of the list's header beside it, its first and last icon on the pane's gutter. */
	.notes-pane-bar {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-2);
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding-inline: calc(var(--parasol-bar-gutter) - var(--parasol-bar-hang-start, 0px)) calc(var(--parasol-bar-gutter-end, var(--parasol-bar-gutter)) - var(--parasol-bar-hang-end, 0px));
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
	/* A folder's or tag's icon on a tile of its color's tint, in the hue's text color (the command
	   palette's tiles, which hold 4.5:1 in every theme). An emoji or an image has no tile. */
	:global([data-notes-demo] .notes-folder-row > .parasol-sidebar-icon[data-icon-type='icon']),
	.notes-header-icon :global(.parasol-icon-value[data-icon-type='icon']) {
		background: var(--notes-tile);
		color: var(--notes-tile-ink);
	}
	/* In the sidebar the icon keeps its place, on the column the footer's icons share, and a 20px tile
	   sits around it. Every name starts at one x, a little further from the icons than the kit's own
	   gap, so it stands 8px clear of a tile and 10 of a plain icon (as Todoist's and ClickUp's do). */
	:global([data-notes-demo] .notes-folder-row > .parasol-sidebar-icon[data-icon-type='icon']) {
		border-radius: var(--parasol-radius-2);
		box-shadow: 0 0 0 var(--parasol-space-0-5) var(--notes-tile);
	}
	:global([data-notes-demo] .parasol-sidebar[data-mode='open'] .parasol-sidebar-item) {
		gap: var(--parasol-space-2-5);
	}
	/* The header's icon at its full 1rem, the tile 0.25rem round it: the palette tile's size and corner. */
	.notes-header-icon :global(.parasol-icon-value[data-icon-type='icon']) {
		border-radius: var(--parasol-radius-2);
		box-shadow: 0 0 0 var(--parasol-space-1) var(--notes-tile);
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
	/* A row's second and third lines: its tags, then its opening words. */
	.notes-sub {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		min-width: 0;
		flex: 1;
	}
	.notes-tags {
		display: flex;
		align-items: center;
		min-width: 0;
		height: var(--parasol-control-h-xs);
		overflow: hidden;
	}
	/* An empty Tags: the views' faint placeholder (an empty property in a list row), a click on which sets it. */
	.notes-tags :global(.notes-tags-placeholder) {
		gap: var(--parasol-space-1);
		height: auto;
		min-height: 0;
		padding-block: 0;
		padding-inline: var(--parasol-space-1);
		margin-inline-start: calc(-1 * var(--parasol-space-1));
		border-radius: var(--parasol-radius-4);
		font-size: var(--parasol-type-caption);
		font-weight: inherit;
		color: var(--muted-foreground);
		opacity: 0.6;
		cursor: pointer;
		transition:
			opacity var(--parasol-duration-fast),
			background-color var(--parasol-duration-fast);
	}
	/* Out of the tab order, but a click focuses it: the same fill then, while its picker opens. */
	.notes-tags :global(.notes-tags-placeholder:hover),
	.notes-tags :global(.notes-tags-placeholder:focus-within) {
		opacity: 1;
		color: var(--foreground);
		background: var(--accent);
	}
	.notes-row :global(.notes-properties) {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: var(--parasol-overscroll, none);
		scrollbar-gutter: stable;
		/* On the bar's edges; the scrollbar's room comes out of the end side. */
		padding: var(--parasol-inset) max(0px, calc(var(--parasol-gutter-end) - var(--parasol-scrollbar-gutter))) var(--parasol-inset) var(--parasol-gutter);
	}
	.notes-row :global(.notes-outline) {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: var(--parasol-overscroll, none);
		scrollbar-gutter: stable;
		/* As the properties', each row's fill reaching 8px past its text. */
		padding: var(--parasol-space-2) max(0px, calc(var(--parasol-gutter-end) - var(--parasol-space-2) - var(--parasol-scrollbar-gutter))) var(--parasol-space-2) calc(var(--parasol-gutter) - var(--parasol-space-2));
	}
	/* Nothing to scroll: both sides even (paneEnd). */
	.notes-row :global(.notes-properties[data-pane-end='even']) {
		scrollbar-gutter: auto;
		padding-inline-end: var(--parasol-gutter-end);
	}
	.notes-row :global(.notes-outline[data-pane-end='even']) {
		scrollbar-gutter: auto;
		padding-inline-end: calc(var(--parasol-gutter-end) - var(--parasol-space-2));
	}
	.notes-loading {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		padding: var(--parasol-space-12) var(--parasol-space-8);
	}
</style>
