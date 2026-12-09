/**
 * Parasol Bench's collections: each one's fields (ids as the bench data writes them), its ref kind,
 * where the sidebar lists it, and the saved views it starts with. A link is a `ref` field whose
 * values are `<kind>:<id>`. A ref field with `back` names the field on the other collection that
 * lists the rows pointing at it; the data holds one side and links.ts fills in the other.
 */
import type { Choice, Field, ViewConfig } from '@parasolui/views/core'
import { groupBy, makeView } from '@parasolui/views/core'
import type { IconName } from '@parasolui/ui/icons'

export type Section = 'Collections' | 'Reference' | 'Join tables' | 'Media'
export const SECTIONS: Section[] = ['Collections', 'Reference', 'Join tables', 'Media']

/** A ref field, and the field on its collection that links back. */
export type BenchField = Field & { back?: string }

export type Collection = {
	/** Its file's name in the data (`<key>.json`), and its key in manifest.json. */
	key: string
	label: string
	/** Its address (`#/<slug>/…`). */
	slug: string
	/** One row, in a sentence ("an artwork"). */
	one: string
	icon: IconName
	/** A ref to one of its rows is `<kind>:<row id>`. */
	kind: string
	section: Section
	fields: BenchField[]
	/** Its saved views, made the first time it's shown. */
	starters: (fields: Field[]) => ViewConfig[]
	/** The fields its hover card lists. */
	peek: string[]
	/** A field whose text the hover card shows under them. */
	about?: string
	/** A join table: left out of the command bar's search. */
	join?: boolean
	/** Too big to fetch with the rest at start: loaded when first opened. */
	big?: boolean
	/** Text fields holding a file's path in the data (a video), made into addresses like pictures. */
	paths?: string[]
}

// Field makers. Everything is read-only: it comes from the bench data.
const ro = <F extends BenchField>(f: F): F => ({ ...f, readOnly: true })
const text = (id: string, name: string, extra: Partial<Field> = {}): BenchField => ro({ id, name, type: 'text', plain: true, ...extra })
const title = (name = 'Name'): BenchField => text('name', name, { primary: true })
const number = (id: string, name: string, extra: Partial<Field> = {}): BenchField => ro({ id, name, type: 'number', ...extra })
const date = (id: string, name: string): BenchField => ro({ id, name, type: 'date' })
const choice = (id: string, name: string): BenchField => ro({ id, name, type: 'choice' })
const multi = (id: string, name: string): BenchField => ro({ id, name, type: 'multi' })
const check = (id: string, name: string): BenchField => ro({ id, name, type: 'checkbox' })
const image = (id: string, name: string, extra: Partial<Field> = {}): BenchField => ro({ id, name, type: 'image', ...extra })
const url = (id: string, name: string): BenchField => ro({ id, name, type: 'url' })
/** A link to `kind`'s rows; `back` is the field there that lists this collection's rows. */
const ref = (id: string, name: string, kind: string, o: { one?: boolean; back?: string } = {}): BenchField =>
	ro({ id, name, type: 'ref', refKinds: [kind], ...(o.one ? {} : { many: true }), ...(o.back ? { back: o.back } : {}) })

/** A view showing these fields in this order, the rest hidden. */
function view(fields: Field[], show: string[], patch: Partial<ViewConfig>): ViewConfig {
	const v = makeView(fields, patch)
	const have = new Set(fields.map((f) => f.id))
	const shown = show.filter((id) => have.has(id))
	v.fields = [...shown.map((id) => ({ id, hidden: false })), ...fields.filter((f) => !shown.includes(f.id)).map((f) => ({ id: f.id, hidden: true }))]
	return v
}
function grouped(fields: Field[], by: string, show: string[], patch: Partial<ViewConfig>): ViewConfig {
	const v = view(fields, show, patch)
	groupBy(v, fields.find((f) => f.id === by) ?? null)
	if (v.kind === 'board' && v.group) v.group.hideEmpty = true
	return v
}
function cards(v: ViewConfig, cover: string, fit: 'cover' | 'contain' = 'cover', size: 's' | 'm' | 'l' = 'm') {
	v.gallery = { ...v.gallery, cover, fit, size }
	return v
}
function calendar(v: ViewConfig, field: string, color?: string) {
	v.calendar = { field, ...(color ? { color } : {}) }
	return v
}
const asc = (f: string) => [{ field: f, dir: 'asc' as const }]
const desc = (f: string) => [{ field: f, dir: 'desc' as const }]

export const COLLECTIONS: Collection[] = [
	{
		key: 'artworks',
		label: 'Artworks',
		slug: 'artworks',
		one: 'an artwork',
		icon: 'lucide:frame',
		kind: 'artwork',
		section: 'Collections',
		peek: ['artists', 'dateText', 'medium'],
		about: 'description',
		fields: [
			title('Title'),
			image('image', 'Image'),
			image('imageLarge', 'Large image', { pageCover: true }),
			ref('artists', 'Artists', 'person', { back: 'artworks' }),
			text('dateText', 'Date'),
			date('date', 'Date started'),
			ref('century', 'Century', 'century', { one: true, back: 'artworks' }),
			ref('place', 'Place of origin', 'place', { one: true, back: 'artworks' }),
			ref('styles', 'Styles', 'style', { back: 'artworks' }),
			ref('subjects', 'Subjects', 'subject', { back: 'artworks' }),
			choice('type', 'Type'),
			choice('department', 'Department'),
			text('medium', 'Medium'),
			text('dimensions', 'Dimensions'),
			text('credit', 'Credit line'),
			text('description', 'Description'),
			url('link', 'Art Institute of Chicago'),
		],
		starters: (f) => [
			cards(view(f, ['name', 'image', 'artists', 'dateText'], { name: 'Gallery', kind: 'gallery', sorts: asc('date') }), 'image'),
			view(f, ['name', 'image', 'artists', 'dateText', 'century', 'place', 'styles', 'type', 'medium', 'department'], { name: 'All artworks', sorts: asc('date') }),
			cards(grouped(f, 'century', ['name', 'image', 'artists', 'dateText'], { name: 'By century', kind: 'list', sorts: asc('date') }), 'image'),
			cards(grouped(f, 'department', ['name', 'image', 'artists'], { name: 'By department', kind: 'board', sorts: asc('date') }), 'image', 'cover', 's'),
		],
	},
	{
		key: 'books',
		label: 'Books',
		slug: 'books',
		one: 'a book',
		icon: 'lucide:book-open',
		kind: 'book',
		section: 'Collections',
		peek: ['authors', 'issued', 'language'],
		about: 'summary',
		fields: [
			title('Title'),
			image('cover', 'Cover', { pageCover: true }),
			ref('authors', 'Authors', 'person', { back: 'books' }),
			date('issued', 'Released'),
			ref('century', 'Century', 'century', { one: true, back: 'books' }),
			ref('subjects', 'Subjects', 'subject', { back: 'books' }),
			multi('shelves', 'Bookshelves'),
			choice('language', 'Language'),
			number('downloads', 'Downloads'),
			number('words', 'Words'),
			text('summary', 'Summary'),
			url('link', 'Project Gutenberg'),
		],
		starters: (f) => [
			view(f, ['name', 'cover', 'authors', 'issued', 'language', 'subjects', 'downloads'], { name: 'All books', sorts: desc('downloads') }),
			cards(view(f, ['name', 'cover', 'authors'], { name: 'Covers', kind: 'gallery', sorts: desc('downloads') }), 'cover', 'contain'),
			cards(grouped(f, 'language', ['name', 'cover', 'authors'], { name: 'By language', kind: 'board', sorts: desc('downloads') }), 'cover', 'contain', 's'),
			grouped(f, 'century', ['name', 'authors', 'downloads'], { name: 'By century', kind: 'list', sorts: desc('downloads') }),
		],
	},
	{
		key: 'earthquakes',
		label: 'Earthquakes',
		slug: 'earthquakes',
		one: 'an earthquake',
		icon: 'lucide:activity',
		kind: 'earthquake',
		section: 'Collections',
		big: true,
		peek: ['time', 'magnitude', 'depth'],
		fields: [
			title('Place'),
			date('time', 'Time'),
			number('magnitude', 'Magnitude'),
			choice('magType', 'Magnitude type'),
			number('depth', 'Depth', { unit: 'km' }),
			number('lat', 'Latitude'),
			number('lon', 'Longitude'),
			choice('type', 'Type'),
			choice('alert', 'Alert'),
			check('tsunami', 'Tsunami'),
			number('felt', 'Felt reports'),
			url('link', 'USGS'),
		],
		starters: (f) => [
			view(f, ['name', 'time', 'magnitude', 'depth', 'magType', 'type', 'alert', 'tsunami', 'felt'], { name: 'All earthquakes', sorts: desc('time') }),
			view(f, ['name', 'time', 'magnitude', 'depth', 'tsunami', 'felt'], { name: 'Strongest', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'magnitude', op: '≥', value: 7 }] }),
			calendar(view(f, ['name', 'magnitude'], { name: 'Calendar', kind: 'calendar', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'magnitude', op: '≥', value: 5 }] }), 'time', 'alert'),
			grouped(f, 'alert', ['name', 'time', 'magnitude'], { name: 'By alert', kind: 'board', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'alert', op: 'filled' }] }),
		],
	},
	{
		key: 'videos',
		label: 'Videos',
		slug: 'videos',
		one: 'a video',
		icon: 'lucide:clapperboard',
		kind: 'video',
		section: 'Media',
		peek: ['channel', 'published', 'duration'],
		about: 'description',
		paths: ['file'],
		fields: [
			title('Title'),
			image('thumb', 'Thumbnail'),
			choice('channel', 'Channel'),
			date('published', 'Published'),
			number('duration', 'Length', { unit: 'min' }),
			number('views', 'Views'),
			ref('people', 'People', 'person', { back: 'videos' }),
			text('description', 'Description'),
			text('youtube', 'YouTube ID'),
			text('file', 'File'),
			url('link', 'Link'),
		],
		starters: (f) => [
			cards(view(f, ['name', 'thumb', 'channel', 'published'], { name: 'Gallery', kind: 'gallery', sorts: desc('published') }), 'thumb'),
			view(f, ['name', 'thumb', 'channel', 'published', 'duration', 'views', 'people'], { name: 'All videos', sorts: desc('published') }),
			cards(grouped(f, 'channel', ['name', 'thumb', 'published'], { name: 'By channel', kind: 'board', sorts: desc('published') }), 'thumb', 'cover', 's'),
			calendar(view(f, ['name', 'channel'], { name: 'Calendar', kind: 'calendar', sorts: asc('published') }), 'published', 'channel'),
		],
	},
	{
		key: 'people',
		label: 'People',
		slug: 'people',
		one: 'a person',
		icon: 'lucide:users',
		kind: 'person',
		section: 'Reference',
		peek: ['roles', 'born', 'died'],
		about: 'description',
		fields: [
			title(),
			image('portrait', 'Portrait', { pageCover: true }),
			ref('roles', 'Roles', 'role', { back: 'people' }),
			text('lifespan', 'Lived'),
			date('born', 'Born'),
			date('died', 'Died'),
			ref('birthplace', 'Birthplace', 'place', { one: true, back: 'people' }),
			text('nationality', 'Nationality'),
			ref('artworks', 'Artworks', 'artwork'),
			ref('books', 'Books', 'book'),
			ref('videos', 'Videos', 'video'),
			text('description', 'Description'),
			url('link', 'Wikidata'),
		],
		starters: (f) => [
			view(f, ['name', 'portrait', 'roles', 'lifespan', 'nationality', 'artworks', 'books', 'videos'], { name: 'All people', sorts: asc('name') }),
			cards(view(f, ['name', 'portrait', 'roles', 'lifespan'], { name: 'Portraits', kind: 'gallery', sorts: asc('name'), filters: [{ id: 'f1', field: 'portrait', op: 'filled' }] }), 'portrait'),
			grouped(f, 'roles', ['name', 'lifespan', 'nationality'], { name: 'By role', kind: 'board', sorts: asc('name') }),
		],
	},
	{
		key: 'roles',
		label: 'Roles',
		slug: 'roles',
		one: 'a role',
		icon: 'lucide:id-card',
		kind: 'role',
		section: 'Reference',
		peek: ['people'],
		fields: [title(), ref('people', 'People', 'person')],
		starters: (f) => [view(f, ['name', 'people'], { name: 'All roles', sorts: asc('name') })],
	},
	{
		key: 'places',
		label: 'Places',
		slug: 'places',
		one: 'a place',
		icon: 'lucide:map-pin',
		kind: 'place',
		section: 'Reference',
		peek: ['country', 'artworks'],
		fields: [
			title(),
			choice('country', 'Country'),
			number('lat', 'Latitude'),
			number('lon', 'Longitude'),
			ref('artworks', 'Artworks', 'artwork'),
			ref('people', 'People born here', 'person'),
			url('link', 'Wikidata'),
		],
		starters: (f) => [
			view(f, ['name', 'country', 'artworks', 'people'], { name: 'All places', sorts: asc('name') }),
			grouped(f, 'country', ['name', 'artworks'], { name: 'By country', kind: 'list', sorts: asc('name') }),
		],
	},
	{
		key: 'styles',
		label: 'Styles',
		slug: 'styles',
		one: 'a style',
		icon: 'lucide:palette',
		kind: 'style',
		section: 'Reference',
		peek: ['artworks'],
		fields: [title(), ref('artworks', 'Artworks', 'artwork'), url('link', 'Link')],
		starters: (f) => [view(f, ['name', 'artworks'], { name: 'All styles', sorts: asc('name') })],
	},
	{
		key: 'subjects',
		label: 'Subjects',
		slug: 'subjects',
		one: 'a subject',
		icon: 'lucide:tag',
		kind: 'subject',
		section: 'Reference',
		peek: ['artworks', 'books'],
		fields: [title(), ref('artworks', 'Artworks', 'artwork'), ref('books', 'Books', 'book')],
		starters: (f) => [view(f, ['name', 'artworks', 'books'], { name: 'All subjects', sorts: asc('name') })],
	},
	{
		key: 'centuries',
		label: 'Centuries',
		slug: 'centuries',
		one: 'a century',
		icon: 'lucide:hourglass',
		kind: 'century',
		section: 'Reference',
		peek: ['artworks', 'books'],
		fields: [title(), number('start', 'Starts'), ref('artworks', 'Artworks', 'artwork'), ref('books', 'Books', 'book')],
		starters: (f) => [view(f, ['name', 'start', 'artworks', 'books'], { name: 'All centuries', sorts: asc('start') })],
	},
]

export const byKey = new Map(COLLECTIONS.map((c) => [c.key, c]))
export const byKind = new Map(COLLECTIONS.map((c) => [c.kind, c]))
export const bySlug = new Map(COLLECTIONS.map((c) => [c.slug, c]))

/** A choice field's options: every value its rows hold, in order. */
export function choicesOf(rows: { values: Record<string, unknown> }[], f: Field): Choice[] {
	const seen = new Set<string>()
	for (const r of rows) {
		const v = r.values[f.id]
		for (const x of Array.isArray(v) ? v : v == null || v === '' ? [] : [v]) seen.add(String(x))
	}
	return [...seen].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((id) => ({ id, label: id }))
}
