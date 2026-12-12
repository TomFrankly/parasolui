/**
 * The Database demo's commands, for its action registry beside the view's own (`host.actions()`):
 * go to each saved view, open an artwork by its title or artist, New row, and sorting and grouping the view on screen by a few of its
 * properties. Each is enabled only when it would change something.
 */
import type { Action, Item } from '@parasolui/ui/actions'
import { groupBy, type Field, type SortRule, type ViewConfig } from '@parasolui/views/core'

/** What the commands act on: the views, the one on screen, and the ViewHost showing it. */
export type DatabaseApp = {
	fields: Field[]
	all: ViewConfig[]
	shown: () => ViewConfig
	go: (id: string) => void
	/** The artworks to search, and opening one. */
	rows: () => { id: string; title: string; artist?: string; type?: string }[]
	open: (id: string) => void
	openPalette: (at: string) => void
	host: { addRow: () => string | undefined }
}

export const KIND_ICON: Record<string, string> = { table: 'lucide:table', gallery: 'lucide:layout-grid', board: 'lucide:columns-3', list: 'lucide:list' }

/** The sorts offered: text A → Z, the year both ways. */
const SORTS: { field: string; dir: SortRule['dir']; words: string }[] = [
	{ field: 'name', dir: 'asc', words: 'A → Z' },
	{ field: 'artist', dir: 'asc', words: 'A → Z' },
	{ field: 'year', dir: 'asc', words: 'Low → High' },
	{ field: 'year', dir: 'desc', words: 'High → Low' },
	{ field: 'department', dir: 'asc', words: 'A → Z' },
]
const GROUPS = ['department', 'type', 'century']

export function databaseCommands(app: DatabaseApp): Action[] {
	const name = (id: string) => app.fields.find((f) => f.id === id)?.name ?? id
	const sorted = (field: string, dir: string) => {
		const s = app.shown().sorts
		return s.length === 1 && s[0].field === field && s[0].dir === dir
	}
	return [
		...app.all.map(
			(v): Action => ({
				id: `go.${v.id}`,
				label: `Go to ${v.name}`,
				group: 'Go to',
				icon: KIND_ICON[v.kind] ?? 'lucide:table',
				enabled: () => app.shown().id !== v.id,
				run: () => app.go(v.id),
			}),
		),
		{
			id: 'artwork.find',
			label: 'Open artwork…',
			group: 'Rows',
			icon: 'lucide:search',
			aliases: ['find', 'search', 'artist'],
			page: (): Item[] =>
				app.rows().map((r) => ({ id: `artwork:${r.id}`, label: r.title, hint: r.artist, aliases: [r.artist ?? '', r.type ?? ''], icon: 'lucide:image', run: () => app.open(r.id) })),
			run: () => app.openPalette('artwork.find'),
		},
		{
			id: 'row.new',
			label: 'New row',
			group: 'Rows',
			icon: 'lucide:plus',
			aliases: ['add', 'create'],
			run: () => app.host.addRow(),
		},
		...SORTS.map(
			(s): Action => ({
				id: `sort.${s.field}.${s.dir}`,
				label: `Sort by ${name(s.field)}, ${s.words}`,
				group: 'Sort',
				icon: s.dir === 'asc' ? 'lucide:arrow-up-narrow-wide' : 'lucide:arrow-down-wide-narrow',
				enabled: () => !sorted(s.field, s.dir),
				run: () => (app.shown().sorts = [{ field: s.field, dir: s.dir }]),
			}),
		),
		{ id: 'sort.remove', label: 'Remove sort', group: 'Sort', icon: 'lucide:arrow-up-down', enabled: () => app.shown().sorts.length > 0, run: () => (app.shown().sorts = []) },
		...GROUPS.map(
			(id): Action => ({
				id: `group.${id}`,
				label: `Group by ${name(id)}`,
				group: 'Group',
				icon: 'lucide:group',
				enabled: () => app.shown().group?.field !== id,
				run: () => {
					const v = app.shown()
					groupBy(v, app.fields.find((f) => f.id === id) ?? null)
					if (v.kind === 'board' && v.group) v.group.hideEmpty = true
				},
			}),
		),
		// A board is its groups: it can change what it groups by, never stop grouping.
		{ id: 'group.remove', label: 'Remove grouping', group: 'Group', icon: 'lucide:ungroup', enabled: () => !!app.shown().group && app.shown().kind !== 'board', run: () => groupBy(app.shown(), null) },
	]
}
