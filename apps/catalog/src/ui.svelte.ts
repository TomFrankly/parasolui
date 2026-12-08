/**
 * The window's state and its actions: which view is open, the selected entry, whether the entry
 * pane and the palette are open. Every command is an action (@parasolui/ui/actions), so the keyboard,
 * the palette and the buttons all run the same thing.
 */
import { ActionRegistry, type KeyOverrides } from '@parasolui/ui/actions'
import { markup, setMarkup } from '@parasolui/markup'
import { persisted } from '@parasolui/ui/persisted.svelte'
import type { SettingsPage, SidebarCollapse, SidebarMode } from '@parasolui/ui/desktop'
import { settingsActions } from '@parasolui/ui/desktop/settings-actions'
import { SHORTCUT_SETTINGS_PAGE } from '@parasolui/ui/desktop/ShortcutSettings.svelte'
import { PALETTE_KEY_TIP, Tips } from '@parasolui/ui/tips.svelte'
import { themeAction } from '@parasolui/ui/theme.svelte'
import { FAMILIES, KINDS, homeView, indexById as byId, isFamily, type Family, type Kind } from './catalog-index'
import { theme } from './theme.svelte'
import { onOpenEntry, views } from './views.svelte'
import { collection } from './museum.svelte'
import { pages } from './wiki/pages.svelte'
import { extras } from './extras.svelte'
import { toaster } from './toaster'

/** A page's id: the catalog's own, or one a copy of it adds (extras.svelte.ts). */
export type View = 'all' | 'draft' | 'views' | 'collection' | 'pages' | Kind | Family | (string & {})
const isView = (v: string): v is View => v === 'all' || v === 'draft' || v === 'views' || v === 'collection' || v === 'pages' || isFamily(v) || KINDS.some((k) => k.id === v) || !!extras.page(v)

const saved = persisted<{ view: View; selected: string | null; sidebar: SidebarMode; collapse?: SidebarCollapse; expanded?: string[] }>('parasol-catalog:ui', { view: 'all', selected: null, sidebar: 'open', collapse: 'rail' })

class Ui {
	palette = $state(false)
	/** The keyboard shortcuts sheet (ShortcutSheet), opened with ?. */
	shortcuts = $state(false)
	/** The page the palette opens straight to (CommandPalette's `at`). */
	paletteAt = $state<string | null>(null)
	/** The entry pane beside the list. DockPane remembers it (id "catalog-entry"). */
	entryOpen = $state<boolean | undefined>(undefined)
	/** Settings (SettingsDialog), and the page it's on. */
	settings = $state(false)
	settingsPage = $state<string | null>(null)
	/** The sidebar's Theme menu, and its page: Settings' Customize… opens it on the look. */
	themeMenu = $state(false)
	themePage = $state<'themes' | 'look'>('themes')
	/** Focuses the shown data view's search (ViewHost's focusSearch), while one is shown. */
	viewSearch: (() => void) | null = null
	/** Set when a sidebar row goes to a data view: the view takes focus once it's drawn (ViewHost's focus), so ↑ ↓ ↵ work there. */
	focusView = $state(false)
	/** The data views' side pane (ViewHost's paneOpen): hidden, the open row stays open. */
	viewPane = $state(true)

	get view() {
		return saved.current.view
	}
	set view(v: View) {
		saved.current.view = v
	}
	get selected() {
		return saved.current.selected
	}
	set selected(id: string | null) {
		saved.current.selected = id
	}
	get sidebar() {
		return saved.current.sidebar
	}
	set sidebar(mode: SidebarMode) {
		saved.current.sidebar = mode
	}
	/** Sidebar rows showing the rows nested under them (SidebarItem's `expanded`), by id. */
	expanded(id: string) {
		return saved.current.expanded?.includes(id) ?? true
	}
	setExpanded(id: string, on: boolean) {
		const all = (saved.current.expanded ??= ['data-editable', 'data-collection'])
		const at = all.indexOf(id)
		if (on && at < 0) all.push(id)
		else if (!on && at >= 0) all.splice(at, 1)
	}
	/** What the sidebar collapses to (⌘B, its button): an icon rail, or hidden. */
	get sidebarCollapse(): SidebarCollapse {
		return saved.current.collapse ?? 'rail'
	}
	set sidebarCollapse(to: SidebarCollapse) {
		saved.current.collapse = to
		if (saved.current.sidebar !== 'open') saved.current.sidebar = to
	}

	/** Open an entry from anywhere (a link in another entry): in this view if it's here, else in its own. */
	show(id: string) {
		const e = byId.get(id)
		if (!e) return
		if (this.view !== 'all' && this.view !== 'draft' && this.view !== e.kind && this.view !== e.family) this.view = homeView(e)
		this.selected = id
		this.entryOpen = true
	}
}

export const ui = new Ui()
onOpenEntry((id) => ui.show(id))

// Every view and entry has an address, `#/<view>/<entry id>` (`#/radius/token:radius.sm`), so a
// person or an agent can be sent straight to it. The address follows what's open.
const hashOf = (view: View, id: string | null) => `#/${view}${id ? `/${id}` : ''}`
/**
 * Whether an entry (or an added page's own row) is one the view lists, so its id goes in the view's
 * address. Switching Foundations family leaves the old family's token selected for a moment: it
 * stays out.
 */
export function belongs(view: View, id: string): boolean {
	const extra = extras.page(view)
	if (extra) return extra.owns?.(id) ?? false
	const e = byId.get(id)
	if (!e) return false
	if (view === 'all' || view === 'draft') return true
	return isFamily(view) ? e.family === view : e.kind === view
}
/** `#/solo/<entry id>` is an example alone (Solo.svelte), which these views leave be. */
export const isSolo = () => location.hash.startsWith('#/solo/')
function readHash() {
	if (isSolo()) return
	// A data view's address can end in what it shows (`?sort=…`, ViewHost's): the route is before it.
	const m = /^#\/([\w-]+)(?:\/([^?]+))?/.exec(location.hash)
	if (!m) return
	const id = m[2] ? decodeURIComponent(m[2]) : null
	if (isView(m[1])) ui.view = m[1]
	else if (m[1] === 'checks') ui.view = 'check'
	const extra = extras.page(ui.view)
	if (extra?.read) extra.read(id)
	else if (id && ui.view === 'views') {
		// `#/views/<view>`, or with a row open `#/views/<view>/<row>` (ViewHost's address keeps the row).
		const [view] = id.split('/')
		if (views.all.some((v) => v.id === view)) views.current = view
	} else if (ui.view === 'pages') pages.go(id ?? 'wiki')
	else if (id && ui.view === 'collection') {
		const [view] = id.split('/')
		if (collection.views.all.some((v) => v.id === view)) collection.views.current = view
	} else if (id && (extra ? extra.owns?.(id) : byId.has(id))) ui.selected = id
}
readHash()
// A hot update (an edit here, or new catalog data) runs this module again without disposing it, so
// the copy before is swapped out rather than left listening: leaks.spec.ts counts window listeners.
const hashHome = globalThis as { __catalogReadHash?: () => void }
if (hashHome.__catalogReadHash) removeEventListener('hashchange', hashHome.__catalogReadHash)
hashHome.__catalogReadHash = readHash
addEventListener('hashchange', readHash)
extras.onAdd('hash', () => hashHome.__catalogReadHash?.())
$effect.root(() => {
	$effect(() => {
		if (isSolo()) return
		// An added page's own row id belongs to its address; an entry's to every other view's.
		const mine = ui.selected !== null && belongs(ui.view, ui.selected)
		const extra = extras.page(ui.view)
		const hash = ui.view === 'views' ? viewsHash('views', views.current) : ui.view === 'collection' ? viewsHash('collection', collection.views.current) : ui.view === 'pages' ? hashOf('pages', pages.current) : extra?.address ? hashOf(ui.view, extra.address()) : hashOf(ui.view, mine ? ui.selected : null)
		if (location.hash !== hash) history.replaceState(null, '', hash)
	})
})
/**
 * A data view's address, keeping the row ViewHost put after it. Switching views keeps the open row
 * (design rule 104), so it moves to the new view's address with it.
 */
function viewsHash(page: 'views' | 'collection', current: string) {
	const base = hashOf(page, current)
	const [path, query] = location.hash.split('?')
	const row = new RegExp(`^#/${page}/[^/]+/(.+)$`).exec(path)?.[1]
	return (row ? `${base}/${row}` : base) + (query ? `?${query}` : '')
}
/** The address of an entry's example alone, optionally in one theme. */
export const soloLink = (id: string, theme?: string) => `${location.origin}${location.pathname}#/solo/${id}${theme ? `?theme=${theme}` : ''}`
/** The address of an entry, in its home view. */
export const linkTo = (id: string) => `${location.origin}${location.pathname}${hashOf(byId.has(id) ? homeView(byId.get(id)!) : 'all', id)}`

/** Settings' pages: SettingsDialog's list, and in the palette as "<Page> settings" (settingsActions). */
export const settingsPages: SettingsPage[] = [
	{ id: 'appearance', label: 'Appearance', icon: 'lucide:palette', keywords: ['Theme', 'Look', 'Preset', 'Layout', 'Window', 'Sidebar', 'Main area', 'Dither', 'Shadow', 'Edges', 'Backdrop', 'Strength', 'Panels', 'Glass', 'Grain', 'Dark mode', 'Collapse to', 'Icon rail', 'Hide sidebar'] },
	SHORTCUT_SETTINGS_PAGE,
	{ id: 'tips', label: 'Tips', icon: 'lucide:lightbulb', keywords: ['Show tips again', 'Shortcut tips'] },
]

/** Rebound shortcuts (Settings › Keyboard shortcuts): only what was changed, so new defaults reach everyone else. */
export const shortcutOverrides = persisted<KeyOverrides>('parasol-catalog:shortcuts', {}, { store: 'changes', sync: true })

export const actions = new ActionRegistry().register(
	{ id: 'app.settings', label: 'Settings', group: 'View', icon: 'lucide:settings', keys: ['Mod+,'], inFields: true, run: () => (ui.settings = true) },
	...settingsActions(settingsPages, (id) => ((ui.settingsPage = id), (ui.settings = true))),
	{ id: 'dev.markup', label: 'Markup mode', labelNow: () => (markup.on ? 'Turn off markup mode' : 'Turn on markup mode'), group: 'View', icon: 'lucide:scan-search', run: () => setMarkup(!markup.on) },
	{ id: 'app.palette', label: 'Command palette', group: 'View', keys: ['Mod+K'], hidden: true, inFields: true, run: () => (ui.palette = !ui.palette) },
	{ id: 'help.shortcuts', label: 'Keyboard shortcuts', group: 'Help', icon: 'lucide:keyboard', keys: ['?'], run: () => (ui.shortcuts = true) },
	{ id: 'view.entry', label: 'Show or hide the entry pane', labelNow: () => ((ui.view === 'views' ? ui.viewPane : ui.entryOpen) ? 'Hide the entry pane' : 'Show the entry pane'), group: 'View', icon: 'lucide:panel-right', keys: ['Mod+\\'], run: () => (ui.view === 'views' ? (ui.viewPane = !ui.viewPane) : (ui.entryOpen = !ui.entryOpen)) },
	{ id: 'view.search', label: 'Search this view', group: 'View', icon: 'lucide:search', keys: ['/'], enabled: () => ui.view === 'views' && !!ui.viewSearch, run: () => ui.viewSearch?.() },
	{ id: 'view.sidebar', label: 'Show or hide the sidebar', labelNow: () => (ui.sidebar !== 'open' ? 'Show the sidebar' : ui.sidebarCollapse === 'hidden' ? 'Hide the sidebar' : 'Collapse the sidebar'), group: 'View', icon: 'lucide:panel-left', keys: ['Mod+B'], run: () => (ui.sidebar = ui.sidebar === 'open' ? ui.sidebarCollapse : 'open') },
	{ id: 'go.all', label: 'Everything', group: 'Go to', icon: 'lucide:library', keys: ['Alt+1'], run: () => (ui.view = 'all') },
	...KINDS.map((k, i) => ({ id: `go.${k.id}`, label: k.label, group: 'Go to', icon: k.icon, keys: [`Alt+${i + 2}`], run: () => (ui.view = k.id) })),
	{ id: 'go.pages', label: 'Pages', group: 'Go to', icon: 'lucide:book-open', run: () => (ui.view = 'pages') },
	{ id: 'pages.reset', label: 'Reset sample pages', group: 'Pages', icon: 'lucide:rotate-ccw', run: () => pages.reset() },
	{ id: 'go.views', label: 'Data views', group: 'Go to', icon: 'lucide:table-2', run: () => (ui.view = 'views') },
	{ id: 'go.collection', label: 'Collection', group: 'Go to', icon: 'lucide:frame', run: () => (ui.view = 'collection') },
	{ id: 'go.draft', label: 'Draft', group: 'Go to', icon: 'lucide:pencil-line', run: () => (ui.view = 'draft') },
	...FAMILIES.map((f) => ({ id: `go.${f.id}`, label: f.label, group: 'Foundations', icon: f.icon, run: () => (ui.view = f.id) })),
	// Set theme… is a gallery of the theme cards; a theme applies on ↵, not as the highlight moves.
	// Customize look opens the Theme menu on its Look page.
	themeAction(theme, () => (ui.paletteAt = 'theme.set'), {}, {
		customize: () => {
			ui.themePage = 'look'
			ui.themeMenu = true
		},
	}),
).useOverrides(shortcutOverrides)

/** The catalog's one-time tips (Settings › Tips lists them): the palette's shortcut tips. */
export const tips = new Tips('parasol-catalog:tips', { toaster }).register(PALETTE_KEY_TIP)
