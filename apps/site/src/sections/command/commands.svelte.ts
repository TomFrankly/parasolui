/**
 * The Command bar section's actions: a notes app's commands in five groups (Notes, Folders,
 * Writing, View, App), with their shortcuts, and four that open a page of their own (Search Notes,
 * Open Note…, Move to…, Go to Folder…) plus the kit's Set theme…. Nothing is destructive: a command
 * only reports what it did (`ran`). The writing modes and the panels really toggle, so their names
 * change ("Focus Mode" ↔ "Exit Focus Mode") and the drawn app behind the palette follows the panels.
 * Set theme… is the kit's, on the site's one theme state, so a pick restyles the whole page.
 */
import { ActionRegistry, type Action, type Item } from '@parasolui/ui/actions'
import { themeAction } from '@parasolui/ui/theme'
import { theme } from '../../demos/notes/theme.svelte'
import { FOLDERS, NOTES, folderName, searchNotes, type SampleNote } from './data'

export class CommandState {
	focus = $state(false)
	hemingway = $state(false)
	paper = $state(false)
	sidebar = $state(true)
	headings = $state(false)
}

export type CommandHost = {
	state: CommandState
	/** Says what a command did, inside the section. */
	ran: (message: string) => void
	/** ⌘K inside the section: opens or closes the palette. */
	toggle: () => void
	/** Opens the palette straight on a page (a page's own shortcut). */
	openAt: (id: string) => void
}

const noteRow = (n: SampleNote, run: () => void): Item => ({
	id: n.id,
	label: n.title,
	icon: 'lucide:file-text',
	hint: folderName(n.folder),
	preview: { title: n.title, text: n.text, icon: 'lucide:file-text', where: folderName(n.folder) },
	run,
})

export function commandBar(host: CommandHost): ActionRegistry {
	const { state: s, ran } = host
	const open = (n: SampleNote) => () => ran(`Opened ${n.title}`)
	const mode = (key: 'focus' | 'hemingway' | 'paper', name: string) => () => {
		s[key] = !s[key]
		ran(`${name} ${s[key] ? 'on' : 'off'}`)
	}
	const kitTheme = themeAction(theme, () => host.openAt('theme.set'), { group: 'App' })
	// A theme pick says so too; the kit's own `run` sets the theme.
	const themes: Action = {
		...kitTheme,
		page: async () => (await kitTheme.page!()).map((i) => ({ ...i, run: () => (i.run(), ran(`Theme: ${i.label}`)) })),
	}
	return new ActionRegistry().register(
		{ id: 'app.palette', label: 'Command bar', group: 'App', keys: ['Mod+K'], hidden: true, inFields: true, run: host.toggle },
		{
			id: 'notes.search',
			label: 'Search Notes',
			group: 'Notes',
			icon: 'lucide:search',
			keys: ['Mod+Shift+F'],
			inFields: true,
			aliases: ['find', 'full text'],
			page: () => NOTES.slice(0, 4).map((n) => noteRow(n, open(n))),
			pageSearched: false,
			search: (q) => searchNotes(q).map((n) => noteRow(n, open(n))),
			run: () => host.openAt('notes.search'),
		},
		{ id: 'note.new', label: 'New Note', group: 'Notes', icon: 'lucide:file-plus', keys: ['Mod+Alt+N'], inFields: true, aliases: ['add', 'create'], run: () => ran('Ran: New Note') },
		{
			id: 'note.open',
			label: 'Open Note…',
			group: 'Notes',
			icon: 'lucide:file-text',
			keys: ['Mod+P'],
			inFields: true,
			aliases: ['go to note', 'find note'],
			page: () => NOTES.map((n) => noteRow(n, open(n))),
			run: () => host.openAt('note.open'),
		},
		{
			id: 'note.move',
			label: 'Move to…',
			group: 'Notes',
			icon: 'lucide:folder-input',
			aliases: ['move note'],
			page: () => FOLDERS.map((f) => ({ id: f.id, label: f.name, icon: f.icon, hue: 'blue' as const, run: () => ran(`Moved to ${f.name}`) })),
			pageSearched: false,
			run: () => host.openAt('note.move'),
		},
		{ id: 'note.delete', label: 'Delete Note', group: 'Notes', icon: 'lucide:trash-2', aliases: ['remove'], run: () => ran('Ran: Delete Note (nothing was deleted)') },
		{ id: 'folder.new', label: 'New Folder', group: 'Folders', icon: 'lucide:folder-plus', keys: ['Mod+Alt+Shift+N'], inFields: true, run: () => ran('Ran: New Folder') },
		{
			id: 'folder.go',
			label: 'Go to Folder…',
			group: 'Folders',
			icon: 'lucide:folder',
			aliases: ['open folder'],
			page: () => FOLDERS.map((f) => ({ id: f.id, label: f.name, icon: f.icon, hue: 'blue' as const, run: () => ran(`Opened ${f.name}`) })),
			run: () => host.openAt('folder.go'),
		},
		{ id: 'folder.rename', label: 'Rename Folder', group: 'Folders', icon: 'lucide:pencil', run: () => ran('Ran: Rename Folder') },
		{ id: 'mode.focus', label: 'Focus Mode', labelNow: () => (s.focus ? 'Exit Focus Mode' : 'Focus Mode'), group: 'Writing', icon: 'lucide:scan', keys: ['Mod+Shift+1'], inFields: true, run: mode('focus', 'Focus Mode') },
		{ id: 'mode.hemingway', label: 'Hemingway Mode', labelNow: () => (s.hemingway ? 'Turn Off Hemingway Mode' : 'Hemingway Mode'), group: 'Writing', icon: 'lucide:feather', keys: ['Mod+Shift+2'], inFields: true, run: mode('hemingway', 'Hemingway Mode') },
		{ id: 'mode.paper', label: 'Paper Mode', labelNow: () => (s.paper ? 'Turn Off Paper Mode' : 'Paper Mode'), group: 'Writing', icon: 'lucide:file-text', keys: ['Mod+Shift+3'], inFields: true, run: mode('paper', 'Paper Mode') },
		{
			id: 'view.sidebar',
			label: 'Collapse or Expand Sidebar',
			labelNow: () => (s.sidebar ? 'Collapse Sidebar' : 'Expand Sidebar'),
			group: 'View',
			icon: 'lucide:panel-left',
			keys: ['Mod+\\'],
			inFields: true,
			run: () => ((s.sidebar = !s.sidebar), ran(s.sidebar ? 'Expanded the sidebar' : 'Collapsed the sidebar')),
		},
		{
			id: 'view.headings',
			label: 'Show or Hide Headings',
			labelNow: () => (s.headings ? 'Hide Headings' : 'Show Headings'),
			group: 'View',
			icon: 'lucide:panel-right',
			keys: ['Mod+Shift+\\'],
			inFields: true,
			run: () => ((s.headings = !s.headings), ran(s.headings ? 'Showed the headings' : 'Hid the headings')),
		},
		themes,
		{ id: 'app.settings', label: 'Settings', group: 'App', icon: 'lucide:settings', keys: ['Mod+,'], inFields: true, aliases: ['preferences', 'options'], run: () => ran('Ran: Settings') },
	)
}
