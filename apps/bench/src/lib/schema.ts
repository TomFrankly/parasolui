/**
 * Parasol Bench's shape, in two parts.
 *
 * Collections are the bench data: one file each, with its fields (ids as the data writes them) and
 * its ref kind. A link is a `ref` field whose values are `<kind>:<id>`; one with `back` names the
 * field on the other collection that lists the rows pointing at it (the data holds one side,
 * links.ts fills in the other). People, Places, Subjects and Centuries are shared.
 *
 * Pages are what the sidebar lists, in sections by the kind of thing they show (Artworks, Books,
 * YouTube, Videos, Earthquakes). Each page shows one collection, or the part of it a section is
 * about (Artists: the people with artworks), with its own saved views.
 */
import type { Choice, Field, ViewConfig } from '@parasolui/views/core'
import { groupBy, makeView } from '@parasolui/views/core'
import type { IconName } from '@parasolui/ui/icons'

/** A ref field, and the field on its collection that links back. */
export type BenchField = Field & { back?: string }

export type Collection = {
	/** Its file's key in manifest.json. */
	key: string
	/** One row, in a sentence ("an artwork"). */
	one: string
	icon: IconName
	/** A ref to one of its rows is `<kind>:<row id>`. */
	kind: string
	fields: BenchField[]
	/** The fields its hover card lists. */
	peek: string[]
	/** A field whose text the hover card shows under them, and a row's page starts with. */
	about?: string
	/** A join table: left out of the command bar's search. */
	join?: boolean
	/** Too big to fetch with the rest at start: loaded when a page showing it first opens. */
	big?: boolean
	/** Text fields holding a file's path in the data (a film), made into addresses like pictures. */
	paths?: string[]
}

export type Section = 'Artworks' | 'Books' | 'YouTube' | 'Videos' | 'Earthquakes'
export const SECTIONS: Section[] = ['Artworks', 'Books', 'YouTube', 'Videos', 'Earthquakes']

export type Page = {
	/** Its address (`#/<slug>/…`), and its saved views' key. */
	slug: string
	label: string
	icon: IconName
	section: Section
	/** The collection it shows. */
	collection: string
	/** Only the rows whose values pass (Artists: the people with artworks); every row when unset. */
	only?: (values: Record<string, unknown>) => boolean
	/** Its saved views, made the first time it's shown. */
	starters: (fields: Field[]) => ViewConfig[]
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

export const COLLECTIONS: Collection[] = [
	{
		key: 'artworks',
		one: 'an artwork',
		icon: 'lucide:frame',
		kind: 'artwork',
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
	},
	{
		key: 'books',
		one: 'a book',
		icon: 'lucide:book-open',
		kind: 'book',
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
	},
	{
		key: 'youtube',
		one: 'a YouTube video',
		icon: 'lucide:youtube',
		kind: 'youtube',
		peek: ['channel', 'published', 'views'],
		about: 'description',
		fields: [
			title('Title'),
			image('thumb', 'Thumbnail'),
			ref('channel', 'Channel', 'channel', { one: true, back: 'videos' }),
			date('published', 'Published'),
			number('duration', 'Length', { unit: 'min' }),
			number('views', 'Views'),
			number('likes', 'Likes'),
			number('comments', 'Comments'),
			choice('category', 'Category'),
			multi('tags', 'Tags'),
			check('short', 'Short'),
			check('captions', 'Captions'),
			ref('playlists', 'Playlists', 'playlist'),
			text('youtube', 'YouTube ID'),
			text('description', 'Description'),
			url('link', 'YouTube'),
		],
	},
	{
		key: 'channels',
		one: 'a channel',
		icon: 'lucide:tv',
		kind: 'channel',
		peek: ['handle', 'subscribers', 'videoCount'],
		about: 'description',
		fields: [
			title(),
			image('avatar', 'Image'),
			text('handle', 'Handle'),
			number('subscribers', 'Subscribers'),
			number('videoCount', 'Videos on YouTube'),
			number('views', 'Views'),
			date('started', 'Started'),
			ref('videos', 'Videos', 'youtube'),
			ref('playlists', 'Playlists', 'playlist'),
			text('description', 'Description'),
			url('link', 'YouTube'),
		],
	},
	{
		key: 'playlists',
		one: 'a playlist',
		icon: 'lucide:list-video',
		kind: 'playlist',
		peek: ['channel', 'count'],
		about: 'description',
		fields: [
			title(),
			image('thumb', 'Thumbnail'),
			ref('channel', 'Channel', 'channel', { one: true, back: 'playlists' }),
			ref('videos', 'Videos', 'youtube', { back: 'playlists' }),
			number('count', 'Videos on YouTube'),
			date('published', 'Created'),
			ref('items', 'Items', 'item'),
			text('description', 'Description'),
			url('link', 'YouTube'),
		],
	},
	{
		key: 'playlistItems',
		one: 'a playlist item',
		icon: 'lucide:list-ordered',
		kind: 'item',
		join: true,
		peek: ['playlist', 'video', 'position'],
		fields: [
			title('Item'),
			ref('playlist', 'Playlist', 'playlist', { one: true, back: 'items' }),
			ref('video', 'Video', 'youtube', { one: true }),
			number('position', 'Position'),
			date('added', 'Added'),
		],
	},
	{
		key: 'films',
		one: 'a film',
		icon: 'lucide:film',
		kind: 'film',
		peek: ['released', 'duration', 'people'],
		about: 'description',
		paths: ['file'],
		fields: [
			title('Title'),
			image('poster', 'Poster'),
			date('released', 'Released'),
			number('duration', 'Length', { unit: 'min' }),
			ref('people', 'People', 'person', { back: 'films' }),
			text('file', 'File'),
			text('description', 'Description'),
			url('link', 'Link'),
		],
	},
	{
		key: 'earthquakes',
		one: 'an earthquake',
		icon: 'lucide:activity',
		kind: 'earthquake',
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
	},
	{
		key: 'people',
		one: 'a person',
		icon: 'lucide:users',
		kind: 'person',
		peek: ['roles', 'lifespan', 'nationality'],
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
			ref('films', 'Films', 'film'),
			text('description', 'Description'),
			url('link', 'Wikidata'),
		],
	},
	{ key: 'roles', one: 'a role', icon: 'lucide:id-card', kind: 'role', peek: ['people'], fields: [title(), ref('people', 'People', 'person')] },
	{
		key: 'places',
		one: 'a place',
		icon: 'lucide:map-pin',
		kind: 'place',
		peek: ['country', 'artworks'],
		fields: [title(), choice('country', 'Country'), number('lat', 'Latitude'), number('lon', 'Longitude'), ref('artworks', 'Artworks', 'artwork'), ref('people', 'People born here', 'person'), url('link', 'Wikidata')],
	},
	{ key: 'styles', one: 'a style', icon: 'lucide:palette', kind: 'style', peek: ['artworks'], fields: [title(), ref('artworks', 'Artworks', 'artwork'), url('link', 'Link')] },
	{ key: 'subjects', one: 'a subject', icon: 'lucide:tag', kind: 'subject', peek: ['artworks', 'books'], fields: [title(), ref('artworks', 'Artworks', 'artwork'), ref('books', 'Books', 'book')] },
	{
		key: 'centuries',
		one: 'a century',
		icon: 'lucide:hourglass',
		kind: 'century',
		peek: ['artworks', 'books'],
		fields: [title(), number('start', 'Starts'), ref('artworks', 'Artworks', 'artwork'), ref('books', 'Books', 'book')],
	},
]

export const byKey = new Map(COLLECTIONS.map((c) => [c.key, c]))
export const byKind = new Map(COLLECTIONS.map((c) => [c.kind, c]))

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
/** Rows whose `field` links to something. */
const linked = (field: string) => (v: Record<string, unknown>) => {
	const x = v[field]
	return Array.isArray(x) ? x.length > 0 : x != null && x !== ''
}

export const PAGES: Page[] = [
	// Artworks
	{
		slug: 'artworks',
		label: 'Artworks',
		icon: 'lucide:frame',
		section: 'Artworks',
		collection: 'artworks',
		starters: (f) => [
			cards(view(f, ['name', 'image', 'artists', 'dateText'], { name: 'Gallery', kind: 'gallery', sorts: asc('date') }), 'image'),
			view(f, ['name', 'image', 'artists', 'dateText', 'century', 'place', 'styles', 'type', 'medium', 'department'], { name: 'All artworks', sorts: asc('date') }),
			cards(grouped(f, 'department', ['name', 'image', 'artists'], { name: 'By department', kind: 'board', sorts: asc('date') }), 'image', 'cover', 's'),
			cards(grouped(f, 'century', ['name', 'image', 'artists', 'dateText'], { name: 'By century', kind: 'list', sorts: asc('date') }), 'image'),
		],
	},
	{
		slug: 'artists',
		label: 'Artists',
		icon: 'lucide:users',
		section: 'Artworks',
		collection: 'people',
		only: linked('artworks'),
		starters: (f) => [
			view(f, ['name', 'portrait', 'lifespan', 'nationality', 'birthplace', 'artworks'], { name: 'All artists', sorts: asc('name') }),
			cards(view(f, ['name', 'portrait', 'lifespan'], { name: 'Portraits', kind: 'gallery', sorts: asc('name'), filters: [{ id: 'f1', field: 'portrait', op: 'filled' }] }), 'portrait'),
			grouped(f, 'nationality', ['name', 'lifespan', 'artworks'], { name: 'By nationality', kind: 'list', sorts: asc('name') }),
		],
	},
	{
		slug: 'styles',
		label: 'Styles',
		icon: 'lucide:palette',
		section: 'Artworks',
		collection: 'styles',
		starters: (f) => [view(f, ['name', 'artworks'], { name: 'All styles', sorts: asc('name') })],
	},
	{
		slug: 'art-subjects',
		label: 'Subjects',
		icon: 'lucide:tag',
		section: 'Artworks',
		collection: 'subjects',
		only: linked('artworks'),
		starters: (f) => [view(f, ['name', 'artworks'], { name: 'All subjects', sorts: asc('name') })],
	},
	{
		slug: 'places',
		label: 'Places',
		icon: 'lucide:map-pin',
		section: 'Artworks',
		collection: 'places',
		only: linked('artworks'),
		starters: (f) => [
			view(f, ['name', 'country', 'artworks', 'people'], { name: 'All places', sorts: asc('name') }),
			grouped(f, 'country', ['name', 'artworks'], { name: 'By country', kind: 'list', sorts: asc('name') }),
		],
	},
	{
		slug: 'art-centuries',
		label: 'Centuries',
		icon: 'lucide:hourglass',
		section: 'Artworks',
		collection: 'centuries',
		only: linked('artworks'),
		starters: (f) => [view(f, ['name', 'start', 'artworks'], { name: 'All centuries', sorts: asc('start') })],
	},
	// Books
	{
		slug: 'books',
		label: 'Books',
		icon: 'lucide:book-open',
		section: 'Books',
		collection: 'books',
		starters: (f) => [
			view(f, ['name', 'cover', 'authors', 'issued', 'language', 'subjects', 'downloads'], { name: 'All books', sorts: desc('downloads') }),
			cards(view(f, ['name', 'cover', 'authors'], { name: 'Covers', kind: 'gallery', sorts: desc('downloads') }), 'cover', 'contain'),
			cards(grouped(f, 'language', ['name', 'cover', 'authors'], { name: 'By language', kind: 'board', sorts: desc('downloads') }), 'cover', 'contain', 's'),
			grouped(f, 'century', ['name', 'authors', 'downloads'], { name: 'By century', kind: 'list', sorts: desc('downloads') }),
		],
	},
	{
		slug: 'authors',
		label: 'Authors',
		icon: 'lucide:feather',
		section: 'Books',
		collection: 'people',
		only: linked('books'),
		starters: (f) => [
			view(f, ['name', 'portrait', 'lifespan', 'nationality', 'books'], { name: 'All authors', sorts: asc('name') }),
			cards(view(f, ['name', 'portrait', 'lifespan'], { name: 'Portraits', kind: 'gallery', sorts: asc('name'), filters: [{ id: 'f1', field: 'portrait', op: 'filled' }] }), 'portrait'),
			grouped(f, 'nationality', ['name', 'lifespan', 'books'], { name: 'By nationality', kind: 'list', sorts: asc('name') }),
		],
	},
	{
		slug: 'book-subjects',
		label: 'Subjects',
		icon: 'lucide:tag',
		section: 'Books',
		collection: 'subjects',
		only: linked('books'),
		starters: (f) => [view(f, ['name', 'books'], { name: 'All subjects', sorts: asc('name') })],
	},
	{
		slug: 'book-centuries',
		label: 'Centuries',
		icon: 'lucide:hourglass',
		section: 'Books',
		collection: 'centuries',
		only: linked('books'),
		starters: (f) => [view(f, ['name', 'start', 'books'], { name: 'All centuries', sorts: asc('start') })],
	},
	// YouTube
	{
		slug: 'youtube',
		label: 'Videos',
		icon: 'lucide:youtube',
		section: 'YouTube',
		collection: 'youtube',
		starters: (f) => [
			cards(view(f, ['name', 'thumb', 'channel', 'published'], { name: 'Gallery', kind: 'gallery', sorts: desc('published') }), 'thumb'),
			view(f, ['name', 'thumb', 'channel', 'published', 'duration', 'views', 'likes', 'category', 'short'], { name: 'All videos', sorts: desc('published') }),
			cards(grouped(f, 'channel', ['name', 'thumb', 'published'], { name: 'By channel', kind: 'board', sorts: desc('published') }), 'thumb', 'cover', 's'),
			calendar(view(f, ['name', 'category'], { name: 'Calendar', kind: 'calendar', sorts: asc('published') }), 'published', 'category'),
			view(f, ['name', 'thumb', 'channel', 'views', 'likes', 'comments'], { name: 'Most viewed', sorts: desc('views') }),
		],
	},
	{
		slug: 'channels',
		label: 'Channels',
		icon: 'lucide:tv',
		section: 'YouTube',
		collection: 'channels',
		starters: (f) => [
			cards(view(f, ['name', 'avatar', 'handle', 'subscribers'], { name: 'Gallery', kind: 'gallery', sorts: desc('subscribers') }), 'avatar', 'contain'),
			view(f, ['name', 'avatar', 'handle', 'subscribers', 'views', 'started', 'videos', 'playlists'], { name: 'All channels', sorts: desc('subscribers') }),
		],
	},
	{
		slug: 'playlists',
		label: 'Playlists',
		icon: 'lucide:list-video',
		section: 'YouTube',
		collection: 'playlists',
		starters: (f) => [
			view(f, ['name', 'thumb', 'channel', 'count', 'published', 'videos'], { name: 'All playlists', sorts: desc('published') }),
			cards(view(f, ['name', 'thumb', 'channel', 'count'], { name: 'Gallery', kind: 'gallery', sorts: desc('published') }), 'thumb'),
			grouped(f, 'channel', ['name', 'count'], { name: 'By channel', kind: 'board', sorts: desc('count') }),
		],
	},
	{
		slug: 'playlist-items',
		label: 'Playlist items',
		icon: 'lucide:list-ordered',
		section: 'YouTube',
		collection: 'playlistItems',
		starters: (f) => [
			view(f, ['name', 'playlist', 'video', 'position', 'added'], { name: 'All items', sorts: asc('position') }),
			grouped(f, 'playlist', ['video', 'position'], { name: 'By playlist', kind: 'list', sorts: asc('position') }),
		],
	},
	// Videos
	{
		slug: 'films',
		label: 'Films',
		icon: 'lucide:film',
		section: 'Videos',
		collection: 'films',
		starters: (f) => [
			cards(view(f, ['name', 'poster', 'released', 'duration'], { name: 'Gallery', kind: 'gallery', sorts: asc('released') }), 'poster'),
			view(f, ['name', 'poster', 'released', 'duration', 'people'], { name: 'All films', sorts: asc('released') }),
		],
	},
	{
		slug: 'film-people',
		label: 'Cast and crew',
		icon: 'lucide:users',
		section: 'Videos',
		collection: 'people',
		only: linked('films'),
		starters: (f) => [
			view(f, ['name', 'portrait', 'roles', 'lifespan', 'films'], { name: 'Everyone', sorts: asc('name') }),
			grouped(f, 'roles', ['name', 'films'], { name: 'By role', kind: 'board', sorts: asc('name') }),
		],
	},
	// Earthquakes
	{
		slug: 'earthquakes',
		label: 'Earthquakes',
		icon: 'lucide:activity',
		section: 'Earthquakes',
		collection: 'earthquakes',
		starters: (f) => [
			view(f, ['name', 'time', 'magnitude', 'depth', 'magType', 'type', 'alert', 'tsunami', 'felt'], { name: 'All earthquakes', sorts: desc('time') }),
			view(f, ['name', 'time', 'magnitude', 'depth', 'tsunami', 'felt'], { name: 'Strongest', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'magnitude', op: '≥', value: 7 }] }),
			calendar(view(f, ['name', 'magnitude'], { name: 'Calendar', kind: 'calendar', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'magnitude', op: '≥', value: 5 }] }), 'time', 'alert'),
			grouped(f, 'alert', ['name', 'time', 'magnitude'], { name: 'By alert', kind: 'board', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'alert', op: 'filled' }] }),
		],
	},
]

export const bySlug = new Map(PAGES.map((p) => [p.slug, p]))

/** A choice field's options: every value its rows hold, in order. */
export function choicesOf(rows: { values: Record<string, unknown> }[], f: Field): Choice[] {
	const seen = new Set<string>()
	for (const r of rows) {
		const v = r.values[f.id]
		for (const x of Array.isArray(v) ? v : v == null || v === '' ? [] : [v]) seen.add(String(x))
	}
	return [...seen].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((id) => ({ id, label: id }))
}
