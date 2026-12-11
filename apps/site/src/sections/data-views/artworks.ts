/**
 * The Database demo's artworks (its artworks.json and pictures, read as they are) as a source and
 * the five views the Data views section switches between: the same rows as a table, a board, a
 * gallery, a list and a calendar.
 *
 * The artworks carry a year, never a day, so nothing about them can sit on a calendar. The calendar
 * shows a Visit date instead: a plan for seeing the artworks, not a fact about them. Only artworks
 * the museum lists as on view get one, on days from today on, and any row's Visit can be set or
 * dragged to another day.
 */
import { MemorySource, hueOf, type MemoryRow } from '@parasolui/views'
import { canWrap, groupBy, makeView, setWidth, setWrap, type Choice, type Field, type ViewConfig, type ViewKind } from '@parasolui/views/core'
import data from '../../demos/data/artworks.json'

type Artwork = {
	name: string
	image: { w: number; h: number; color?: string; alt?: string }
	artist?: string
	dateDisplay?: string
	year: number
	century: string
	department: string
	type: string
	medium?: string
	place?: string
	onView: boolean
	dimensions?: string
	creditLine?: string
	about?: string
}

const rows = data.rows as unknown as { id: string; values: Artwork }[]
const pictures = `${import.meta.env.BASE_URL}demos/data/`

/** Every value a field's rows hold, in `order`, each in the hue its name always gets. */
function options(field: 'century' | 'department' | 'type', order: (a: Artwork, b: Artwork) => number = (a, b) => a[field].localeCompare(b[field])): Choice[] {
	const seen = new Set<string>()
	for (const { values } of [...rows].sort((a, b) => order(a.values, b.values))) seen.add(values[field])
	return [...seen].map((id) => ({ id, label: id, hue: hueOf(id) }))
}

export const FIELDS: Field[] = [
	{ id: 'name', name: 'Title', type: 'text', primary: true },
	{ id: 'image', name: 'Image', type: 'image', pageCover: true, readOnly: true },
	{ id: 'artist', name: 'Artist', type: 'text' },
	{ id: 'dateDisplay', name: 'Date', type: 'text' },
	{ id: 'year', name: 'Year', type: 'number', numberFormat: 'plain' },
	{ id: 'century', name: 'Century', type: 'choice', options: options('century', (a, b) => a.year - b.year) },
	{ id: 'department', name: 'Department', type: 'choice', options: options('department') },
	{ id: 'type', name: 'Type', type: 'choice', options: options('type') },
	{ id: 'medium', name: 'Medium', type: 'text' },
	{ id: 'place', name: 'Place of origin', type: 'text' },
	{ id: 'onView', name: 'On view', type: 'checkbox' },
	{ id: 'visit', name: 'Visit', type: 'date' },
]

/** A day `n` days from today, as a date value (YYYY-MM-DD, local time). */
function inDays(n: number): string {
	const d = new Date()
	d.setDate(d.getDate() + n)
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** The plan: a few of the artworks on view, two or three to a visit, spread over the coming weeks. */
const PLAN = [0, 0, 2, 5, 5, 8, 9, 12, 12, 15, 19, 19, 23]
const planned = new Map(rows.filter((r) => r.values.onView).slice(0, PLAN.length).map((r, i) => [r.id, inDays(PLAN[i])]))

export function artworkSource(): MemorySource {
	return new MemorySource(
		FIELDS,
		rows.map(({ id, values: { image, about: _about, creditLine: _credit, dimensions: _dimensions, ...v } }): MemoryRow => ({
			id,
			values: {
				...v,
				image: { src: `${pictures}${id}.webp`, width: image.w, height: image.h, color: image.color, title: image.alt ?? v.name },
				...(planned.has(id) ? { visit: planned.get(id) } : {}),
			},
		})),
	)
}

/** A view showing these properties in this order, the rest hidden. */
function view(kind: ViewKind, show: string[], patch: Partial<ViewConfig> = {}): ViewConfig {
	// A table stays a table beside an open row's side peek (Layout settings' Keep table), whichever
	// view is switched to Table in Settings.
	const v = makeView(FIELDS, { id: kind, name: kind[0].toUpperCase() + kind.slice(1), kind, sidePeek: { show: 'table' }, ...patch })
	v.fields = [...show.map((id) => ({ id, hidden: false })), ...FIELDS.filter((f) => !show.includes(f.id)).map((f) => ({ id: f.id, hidden: true }))]
	return v
}
const cards = (v: ViewConfig, size: 's' | 'm' | 'l'): ViewConfig => ((v.gallery = { ...v.gallery, cover: 'image', fit: 'cover', size }), v)
function grouped(v: ViewConfig, by: string): ViewConfig {
	groupBy(v, FIELDS.find((f) => f.id === by) ?? null)
	if (v.group) v.group.hideEmpty = true
	return v
}
const byYear = [{ field: 'year', dir: 'asc' as const }]

/** The five views, one per layout, in the switcher's order. */
export function artworkViews(): ViewConfig[] {
	const table = view('table', ['name', 'image', 'artist', 'dateDisplay', 'department', 'type', 'century', 'medium', 'place'])
	for (const f of FIELDS) if (canWrap(f)) setWrap(table, f.id, false)
	for (const [id, w] of Object.entries({ name: 300, image: 72, artist: 180, dateDisplay: 120, department: 210, type: 160, century: 140, medium: 220, place: 150 })) setWidth(table, id, w)
	const calendar = view('calendar', ['name'], { calendar: { field: 'visit', color: 'department' } })
	return [
		table,
		cards(grouped(view('board', ['name', 'image', 'artist'], { sorts: byYear }), 'department'), 's'),
		cards(view('gallery', ['name', 'image', 'artist', 'type']), 'm'),
		cards(view('list', ['name', 'image', 'artist', 'dateDisplay', 'department']), 'm'),
		calendar,
	]
}
