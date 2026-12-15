/**
 * The Database demo's commands, for its action registry beside the view's own (`host.actions()`):
 * go to each database, open an artwork or an artist by name, New row, and sorting and grouping the view on screen by a few of its
 * properties. Each is enabled only when it would change something, and a sort or a grouping only
 * where the open database has that property.
 */
import type { Action, Item } from '@parasolui/ui/actions'
import { groupBy, type Field, type SortRule, type ViewConfig } from '@parasolui/views/core'

/** One of the demo's databases, as the sidebar and the commands list it. */
export type Dataset = {
	id: string
	name: string
	icon: string
	fields: Field[]
	views: ViewConfig[]
}

/** A row to open from the palette: its name, a hint (an artwork's artist), and words it's found by. */
export type Findable = {
	id: string
	title: string
	hint?: string
	aliases?: string[]
}

/** What the commands act on: the databases, the one open and its view on screen, and the ViewHost showing it. */
export type DatabaseApp = {
	datasets: Dataset[]
	/** The open database's id. */
	dataset: () => string
	shown: () => ViewConfig
	/** Shows a database, on one of its views (the one it last showed when left out). */
	go: (dataset: string, view?: string) => void
	/** Each database's rows to search, and opening one. */
	rows: (dataset: string) => Findable[]
	open: (dataset: string, id: string) => void
	openPalette: (at: string) => void
	addRow: () => void
}

export const KIND_ICON: Record<string, string> = {
	table: 'lucide:table',
	gallery: 'lucide:layout-grid',
	board: 'lucide:columns-3',
	list: 'lucide:list',
}

/** The sorts offered, on whichever database has the property: text A → Z, numbers both ways. */
const SORTS: { field: string; dir: SortRule['dir']; words: string }[] = [
	{ field: 'name', dir: 'asc', words: 'A → Z' },
	{ field: 'year', dir: 'asc', words: 'Low → High' },
	{ field: 'year', dir: 'desc', words: 'High → Low' },
	{ field: 'born', dir: 'asc', words: 'Low → High' },
	{ field: 'born', dir: 'desc', words: 'High → Low' },
	{ field: 'department', dir: 'asc', words: 'A → Z' },
]
const GROUPS = ['department', 'type', 'century', 'artist', 'nationality']

/** How the palette names a row of each database. */
const OPEN: Record<string, { label: string; icon: string; aliases: string[] }> = {
	artworks: {
		label: 'Open artwork…',
		icon: 'lucide:image',
		aliases: ['find', 'search', 'artist'],
	},
	artists: {
		label: 'Open artist…',
		icon: 'lucide:user',
		aliases: ['find', 'search', 'person'],
	},
}

export function databaseCommands(app: DatabaseApp): Action[] {
	const fields = () => app.datasets.find((d) => d.id === app.dataset())?.fields ?? []
	const field = (id: string) => fields().find((f) => f.id === id)
	const name = (id: string) => app.datasets.flatMap((d) => d.fields).find((f) => f.id === id)?.name ?? id
	const sorted = (f: string, dir: string) => {
		const s = app.shown().sorts
		return s.length === 1 && s[0].field === f && s[0].dir === dir
	}
	return [
		...app.datasets.map((d): Action => ({
			id: `go.${d.id}`,
			label: `Go to ${d.name}`,
			group: 'Go to',
			icon: d.icon,
			enabled: () => app.dataset() !== d.id,
			run: () => app.go(d.id),
		})),
		...app.datasets
			.filter((d) => OPEN[d.id])
			.map((d): Action => ({
				id: `${d.id}.find`,
				label: OPEN[d.id].label,
				group: 'Rows',
				icon: 'lucide:search',
				aliases: OPEN[d.id].aliases,
				page: (): Item[] =>
					app.rows(d.id).map((r) => ({
						id: `${d.id}:${r.id}`,
						label: r.title,
						hint: r.hint,
						aliases: r.aliases,
						icon: OPEN[d.id].icon,
						run: () => app.open(d.id, r.id),
					})),
				run: () => app.openPalette(`${d.id}.find`),
			})),
		{
			id: 'row.new',
			label: 'New row',
			group: 'Rows',
			icon: 'lucide:plus',
			aliases: ['add', 'create'],
			run: () => app.addRow(),
		},
		...SORTS.map((s): Action => ({
			id: `sort.${s.field}.${s.dir}`,
			label: `Sort by ${name(s.field)}, ${s.words}`,
			group: 'Sort',
			icon: s.dir === 'asc' ? 'lucide:arrow-up-narrow-wide' : 'lucide:arrow-down-wide-narrow',
			enabled: () => !!field(s.field) && !sorted(s.field, s.dir),
			run: () => (app.shown().sorts = [{ field: s.field, dir: s.dir }]),
		})),
		{
			id: 'sort.remove',
			label: 'Remove sort',
			group: 'Sort',
			icon: 'lucide:arrow-up-down',
			enabled: () => app.shown().sorts.length > 0,
			run: () => (app.shown().sorts = []),
		},
		...GROUPS.map((id): Action => ({
			id: `group.${id}`,
			label: `Group by ${name(id)}`,
			group: 'Group',
			icon: 'lucide:group',
			enabled: () => !!field(id) && app.shown().group?.field !== id,
			run: () => {
				const v = app.shown()
				groupBy(v, field(id) ?? null)
				if (v.kind === 'board' && v.group) v.group.hideEmpty = true
			},
		})),
		// A board is its groups: it can change what it groups by, never stop grouping.
		{
			id: 'group.remove',
			label: 'Remove grouping',
			group: 'Group',
			icon: 'lucide:ungroup',
			enabled: () => !!app.shown().group && app.shown().kind !== 'board',
			run: () => groupBy(app.shown(), null),
		},
	]
}

/**
 * Go to each database's saved views, under the database's name. The views change (added from the
 * tabs' +, renamed, deleted), so these are made again from the views as they are now.
 */
export function viewCommands(app: Pick<DatabaseApp, 'datasets' | 'shown' | 'go'>): Action[] {
	return app.datasets.flatMap((d) =>
		d.views.map((v): Action => ({
			id: `go.${d.id}.${v.id}`,
			label: `Go to ${v.name}`,
			group: d.name,
			icon: v.icon ?? KIND_ICON[v.kind] ?? 'lucide:table',
			aliases: [d.name],
			enabled: () => app.shown().id !== v.id,
			run: () => app.go(d.id, v.id),
		})),
	)
}
