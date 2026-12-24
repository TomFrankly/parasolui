import type { Choice, Field, ViewConfig } from '@parasolui/views/core'
import { groupBy, makeView } from '@parasolui/views/core'
import type { IconName } from '@parasolui/ui/icon'
import { HUES, type Hue } from '@parasolui/tokens/hues'

export type BenchField = Field

export type Collection = {
	/** Its file's key in manifest.json. */
	key: string
	/** What one row is ("Artwork"), for search groups and hover cards. */
	label: string
	icon: IconName
	/** A ref to one of its rows is `<kind>:<row id>`. */
	kind: string
	fields: BenchField[]
	/** The fields its hover card lists. */
	peek: string[]
	/** A field whose text the hover card shows under them, and a row's page starts with. */
	about?: string
	/** More long text a row's page shows after `about`, each under its heading. */
	sections?: { field: string; heading: string }[]
	/** A join table: left out of the command bar's search. */
	join?: boolean
	/** Too big to fetch with the rest at start: loaded when a page showing it first opens. */
	big?: boolean
	/** Fields holding a file in the data (a film's video, a book's text), made into addresses like pictures. */
	paths?: string[]
	/** Values the app works out from each row's data as it loads (a video's length in minutes). */
	prepare?: (values: Record<string, unknown>) => void
	/** Its rows carry no day: the first ones get a Visit date near today (visits.ts) for its calendar. */
	visits?: boolean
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
	/** Big collections it fetches in the background when it opens, for its rows' links (a place's earthquakes). */
	also?: string[]
	/** Its saved views, made the first time it's shown. */
	starters: (fields: Field[]) => ViewConfig[]
}

const ro = <F extends BenchField>(f: F): F => ({ ...f, readOnly: true })
const text = (id: string, name: string, extra: Partial<Field> = {}): BenchField => ro({ id, name, type: 'text', plain: true, ...extra })
const title = (name = 'Name'): BenchField => text('name', name, { primary: true })
const number = (id: string, name: string, extra: Partial<Field> = {}): BenchField => ro({ id, name, type: 'number', ...extra })
const year = (id: string, name: string): BenchField => number(id, name, { numberFormat: 'plain' })
const date = (id: string, name: string): BenchField => ro({ id, name, type: 'date' })
const choice = (id: string, name: string): BenchField => ro({ id, name, type: 'choice' })
const multi = (id: string, name: string): BenchField => ro({ id, name, type: 'multi' })
const check = (id: string, name: string): BenchField => ro({ id, name, type: 'checkbox' })
const image = (id: string, name: string, extra: Partial<Field> = {}): BenchField => ro({ id, name, type: 'image', ...extra })
const url = (id: string, name: string): BenchField => ro({ id, name, type: 'url' })
const ref = (id: string, name: string, kind: string, o: { one?: boolean } = {}): BenchField => ro({ id, name, type: 'ref', refKinds: [kind], ...(o.one ? {} : { many: true }) })
/** Seconds as minutes, to a tenth. */
export const minutes = (seconds: number) => Math.round(seconds / 6) / 10

/** The Art Institute writes descriptions as HTML. */
const plainText = (v: unknown) =>
	typeof v === 'string'
		? v
				.replace(/<\/p>\s*<p>/g, '\n\n')
				.replace(/<[^>]+>/g, '')
				.replace(/&nbsp;/g, ' ')
				.replace(/&amp;/g, '&')
				.trim()
		: v

export const COLLECTIONS: Collection[] = [
	{
		key: 'artworks',
		label: 'Artwork',
		icon: 'lucide:frame',
		kind: 'artwork',
		peek: ['artists', 'dateDisplay', 'mediumDisplay'],
		about: 'description',
		visits: true,
		sections: [
			{ field: 'provenanceText', heading: 'Provenance' },
			{ field: 'exhibitionHistory', heading: 'Exhibition history' },
			{ field: 'publicationHistory', heading: 'Publication history' },
		],
		// Also run on a page's text as it loads (bench v2 keeps it out of the rows).
		prepare: (v) => {
			for (const f of ['description', 'shortDescription', 'provenanceText', 'exhibitionHistory', 'publicationHistory']) if (f in v) v[f] = plainText(v[f])
		},
		fields: [
			title('Title'),
			image('image', 'Image', { pageCover: true }),
			ref('artists', 'Artists', 'person'),
			text('dateDisplay', 'Date'),
			year('dateStart', 'Year'),
			ref('century', 'Century', 'century', { one: true }),
			ref('place', 'Place of origin', 'place', { one: true }),
			ref('styles', 'Styles', 'style'),
			ref('subjects', 'Subjects', 'subject'),
			ref('techniques', 'Techniques', 'term'),
			ref('materials', 'Materials', 'term'),
			ref('classifications', 'Classifications', 'term'),
			choice('artworkTypeTitle', 'Type'),
			choice('departmentTitle', 'Department'),
			text('mediumDisplay', 'Medium'),
			text('dimensions', 'Dimensions'),
			check('isOnView', 'On view'),
			date('visit', 'Visit'),
			text('creditLine', 'Credit line'),
			url('link', 'Art Institute of Chicago'),
		],
	},
	{
		key: 'books',
		label: 'Book',
		icon: 'lucide:book-open',
		kind: 'book',
		peek: ['authors', 'issued', 'readingLevel'],
		about: 'summary',
		paths: ['text'],
		fields: [
			title('Title'),
			image('cover', 'Cover', { pageCover: true }),
			ref('authors', 'Authors', 'person'),
			ref('illustrators', 'Illustrators', 'person'),
			ref('translators', 'Translators', 'person'),
			ref('century', 'Century', 'century', { one: true }),
			ref('subjects', 'Subjects', 'subject'),
			ref('places', 'Places', 'place'),
			multi('bookshelves', 'Bookshelves'),
			multi('languages', 'Languages'),
			date('issued', 'Added to Gutenberg'),
			number('downloads', 'Downloads'),
			number('words', 'Words'),
			choice('readingLevel', 'Reading level'),
			number('readingEase', 'Reading ease'),
			url('link', 'Project Gutenberg'),
		],
	},
	{
		key: 'videos',
		label: 'Video',
		icon: 'lucide:youtube',
		kind: 'video',
		peek: ['channel', 'published', 'minutes'],
		about: 'description',
		paths: ['video'],
		prepare: (v) => {
			if (typeof v.durationSeconds === 'number') v.minutes = minutes(v.durationSeconds)
		},
		fields: [
			title('Title'),
			image('thumbnail', 'Thumbnail'),
			ref('channel', 'Channel', 'channel', { one: true }),
			choice('source', 'Source'),
			date('published', 'Published'),
			number('minutes', 'Length', { unit: 'min' }),
			number('views', 'Views'),
			number('likes', 'Likes'),
			number('comments', 'Comments'),
			choice('category', 'Category'),
			multi('tags', 'Tags'),
			check('isShort', 'Short'),
			check('hasCaptions', 'Captions'),
			ref('playlists', 'Playlists', 'playlist'),
			ref('directors', 'Directors', 'person'),
			ref('cast', 'Cast', 'person'),
			ref('writers', 'Writers', 'person'),
			ref('producers', 'Producers', 'person'),
			ref('century', 'Century', 'century', { one: true }),
			text('youtubeId', 'YouTube ID'),
			url('link', 'Link'),
		],
	},
	{
		key: 'channels',
		label: 'Channel',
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
			choice('country', 'Country'),
			ref('creator', 'Creator', 'person', { one: true }),
			ref('videos', 'Videos here', 'video'),
			ref('playlists', 'Playlists', 'playlist'),
			text('description', 'Description'),
			url('link', 'YouTube'),
		],
	},
	{
		key: 'playlists',
		label: 'Playlist',
		icon: 'lucide:list-video',
		kind: 'playlist',
		peek: ['channel', 'itemCount'],
		about: 'description',
		fields: [
			title(),
			image('cover', 'Thumbnail'),
			ref('channel', 'Channel', 'channel', { one: true }),
			number('itemCount', 'Videos'),
			date('published', 'Created'),
			ref('videos', 'Videos', 'video'),
			ref('playlistItems', 'Items', 'playlist-item'),
			text('description', 'Description'),
			url('link', 'YouTube'),
		],
	},
	{
		key: 'playlistItems',
		label: 'Playlist item',
		icon: 'lucide:list-ordered',
		kind: 'playlist-item',
		join: true,
		peek: ['playlist', 'video', 'position'],
		fields: [title('Item'), ref('playlist', 'Playlist', 'playlist', { one: true }), ref('video', 'Video', 'video', { one: true }), number('position', 'Position'), date('addedAt', 'Added')],
	},
	{
		key: 'earthquakes',
		label: 'Earthquake',
		icon: 'lucide:activity',
		kind: 'earthquake',
		big: true,
		peek: ['time', 'magnitude', 'depth'],
		fields: [
			title('Earthquake'),
			date('time', 'Time'),
			number('magnitude', 'Magnitude'),
			choice('magType', 'Magnitude type'),
			number('depth', 'Depth', { unit: 'km' }),
			choice('region', 'Region'),
			ref('place', 'Place', 'place', { one: true }),
			number('latitude', 'Latitude'),
			number('longitude', 'Longitude'),
			choice('type', 'Type'),
			choice('network', 'Network'),
			choice('status', 'Status'),
			year('year', 'Year'),
		],
	},
	{
		key: 'people',
		label: 'Person',
		icon: 'lucide:users',
		kind: 'person',
		peek: ['roles', 'birthYear', 'nationality'],
		about: 'description',
		fields: [
			title(),
			image('portraitUrl', 'Portrait', { pageCover: true }),
			ref('roles', 'Roles', 'role'),
			multi('occupations', 'Occupations'),
			year('birthYear', 'Born'),
			year('deathYear', 'Died'),
			ref('century', 'Century', 'century', { one: true }),
			choice('gender', 'Gender'),
			ref('birthPlace', 'Birthplace', 'place', { one: true }),
			ref('deathPlace', 'Place of death', 'place', { one: true }),
			ref('nationality', 'Nationality', 'place'),
			ref('movements', 'Movements', 'style'),
			ref('artworks', 'Artworks', 'artwork'),
			ref('booksWritten', 'Books written', 'book'),
			ref('booksIllustrated', 'Books illustrated', 'book'),
			ref('booksTranslated', 'Books translated', 'book'),
			ref('videosCreated', 'Videos', 'video'),
			ref('videosActed', 'Acted in', 'video'),
			ref('videosDirected', 'Directed', 'video'),
			ref('videosWritten', 'Wrote', 'video'),
			ref('videosProduced', 'Produced', 'video'),
			text('description', 'Description'),
			text('wikidata', 'Wikidata ID'),
		],
	},
	{ key: 'roles', label: 'Role', icon: 'lucide:id-card', kind: 'role', peek: ['count'], fields: [title(), number('count', 'People'), ref('people', 'People', 'person')] },
	{
		key: 'places',
		label: 'Place',
		icon: 'lucide:map-pin',
		kind: 'place',
		peek: ['kind', 'country', 'population'],
		fields: [
			title(),
			choice('kind', 'Type'),
			ref('country', 'Country', 'place', { one: true }),
			number('population', 'Population'),
			number('latitude', 'Latitude'),
			number('longitude', 'Longitude'),
			ref('artworks', 'Artworks', 'artwork'),
			ref('books', 'Books', 'book'),
			ref('peopleBorn', 'People born here', 'person'),
			ref('peopleDied', 'People who died here', 'person'),
			number('earthquakeCount', 'Earthquake count'),
			ref('earthquakes', 'Earthquakes', 'earthquake'),
			text('wikidata', 'Wikidata ID'),
		],
	},
	{
		key: 'styles',
		label: 'Style',
		icon: 'lucide:palette',
		kind: 'style',
		peek: ['artworks', 'people'],
		fields: [title(), ref('artworks', 'Artworks', 'artwork'), ref('people', 'Artists', 'person'), multi('sources', 'Sources'), text('wikidata', 'Wikidata ID')],
	},
	{ key: 'subjects', label: 'Subject', icon: 'lucide:tag', kind: 'subject', peek: ['artworks', 'books'], fields: [title(), ref('artworks', 'Artworks', 'artwork'), ref('books', 'Books', 'book'), multi('sources', 'Sources')] },
	{
		key: 'terms',
		label: 'Technique or material',
		icon: 'lucide:brush',
		kind: 'term',
		peek: ['kind'],
		fields: [
			title(),
			choice('kind', 'Kind'),
			ref('artworksByTechnique', 'Artworks (technique)', 'artwork'),
			ref('artworksByMaterial', 'Artworks (material)', 'artwork'),
			ref('artworksByClassification', 'Artworks (classification)', 'artwork'),
		],
	},
	{
		key: 'centuries',
		label: 'Century',
		icon: 'lucide:hourglass',
		kind: 'century',
		peek: ['artworks', 'books'],
		fields: [title(), year('start', 'Starts'), year('end', 'Ends'), ref('artworks', 'Artworks', 'artwork'), ref('books', 'Books', 'book'), ref('videos', 'Videos', 'video'), ref('people', 'People', 'person')],
	},
]

export const byKey = new Map(COLLECTIONS.map((c) => [c.key, c]))
export const byKind = new Map(COLLECTIONS.map((c) => [c.kind, c]))

/**
 * How a starter view opens rows, as defaults a visitor changes in the view's settings: cards read
 * better in a center peek, and a table stays a table beside a side peek.
 */
function openingDefaults(v: ViewConfig) {
	if (v.kind === 'board' || v.kind === 'gallery') v.openIn ??= 'center'
	else if (v.kind === 'table') v.sidePeek = { ...v.sidePeek, show: v.sidePeek?.show ?? 'table' }
}

/** A view showing these fields in this order, the rest hidden. */
function view(fields: Field[], show: string[], patch: Partial<ViewConfig>): ViewConfig {
	const v = makeView(fields, patch)
	openingDefaults(v)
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
			cards(view(f, ['name', 'image', 'artists', 'dateDisplay'], { name: 'Gallery', kind: 'gallery', sorts: asc('dateStart'), filters: [{ id: 'f1', field: 'image', op: 'filled' }] }), 'image'),
			view(f, ['name', 'image', 'artists', 'dateDisplay', 'century', 'place', 'styles', 'artworkTypeTitle', 'mediumDisplay', 'departmentTitle'], { name: 'All artworks', sorts: asc('dateStart') }),
			cards(grouped(f, 'departmentTitle', ['name', 'image', 'artists'], { name: 'By department', kind: 'board', sorts: asc('dateStart') }), 'image', 'cover', 's'),
			cards(grouped(f, 'century', ['name', 'image', 'artists', 'dateDisplay'], { name: 'By century', kind: 'list', sorts: asc('dateStart') }), 'image'),
			calendar(view(f, ['name'], { name: 'Visits', kind: 'calendar', sorts: asc('dateStart') }), 'visit', 'departmentTitle'),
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
			view(f, ['name', 'portraitUrl', 'birthYear', 'deathYear', 'nationality', 'movements', 'artworks'], { name: 'All artists', sorts: asc('name') }),
			cards(view(f, ['name', 'portraitUrl', 'birthYear', 'deathYear'], { name: 'Portraits', kind: 'gallery', sorts: asc('birthYear'), filters: [{ id: 'f1', field: 'portraitUrl', op: 'filled' }] }), 'portraitUrl'),
			grouped(f, 'century', ['name', 'birthYear', 'artworks'], { name: 'By century', kind: 'list', sorts: asc('birthYear') }),
		],
	},
	{
		slug: 'styles',
		label: 'Styles',
		icon: 'lucide:palette',
		section: 'Artworks',
		collection: 'styles',
		only: linked('artworks'),
		starters: (f) => [view(f, ['name', 'artworks', 'people'], { name: 'All styles', sorts: asc('name') })],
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
		slug: 'techniques',
		label: 'Techniques and materials',
		icon: 'lucide:brush',
		section: 'Artworks',
		collection: 'terms',
		starters: (f) => [
			view(f, ['name', 'kind', 'artworksByTechnique', 'artworksByMaterial', 'artworksByClassification'], { name: 'All', sorts: asc('name') }),
			grouped(f, 'kind', ['name'], { name: 'By kind', kind: 'board', sorts: asc('name') }),
		],
	},
	{
		slug: 'art-places',
		label: 'Places',
		icon: 'lucide:map-pin',
		section: 'Artworks',
		collection: 'places',
		only: linked('artworks'),
		starters: (f) => [
			view(f, ['name', 'kind', 'country', 'artworks', 'peopleBorn'], { name: 'All places', sorts: asc('name') }),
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
		starters: (f) => [view(f, ['name', 'start', 'artworks', 'people'], { name: 'All centuries', sorts: asc('start') })],
	},
	// Books
	{
		slug: 'books',
		label: 'Books',
		icon: 'lucide:book-open',
		section: 'Books',
		collection: 'books',
		starters: (f) => [
			view(f, ['name', 'cover', 'authors', 'century', 'languages', 'subjects', 'readingLevel', 'downloads'], { name: 'All books', sorts: desc('downloads') }),
			cards(view(f, ['name', 'cover', 'authors'], { name: 'Covers', kind: 'gallery', sorts: desc('downloads'), filters: [{ id: 'f1', field: 'cover', op: 'filled' }] }), 'cover', 'contain'),
			cards(grouped(f, 'readingLevel', ['name', 'cover', 'authors'], { name: 'By reading level', kind: 'board', sorts: desc('downloads') }), 'cover', 'contain', 's'),
			grouped(f, 'century', ['name', 'authors', 'downloads'], { name: 'By century', kind: 'list', sorts: desc('downloads') }),
			calendar(view(f, ['name'], { name: 'Added to Gutenberg', kind: 'calendar', sorts: desc('downloads') }), 'issued', 'readingLevel'),
		],
	},
	{
		slug: 'authors',
		label: 'Authors',
		icon: 'lucide:feather',
		section: 'Books',
		collection: 'people',
		only: linked('booksWritten'),
		starters: (f) => [
			view(f, ['name', 'portraitUrl', 'birthYear', 'deathYear', 'nationality', 'booksWritten'], { name: 'All authors', sorts: asc('name') }),
			cards(view(f, ['name', 'portraitUrl', 'birthYear', 'deathYear'], { name: 'Portraits', kind: 'gallery', sorts: asc('birthYear'), filters: [{ id: 'f1', field: 'portraitUrl', op: 'filled' }] }), 'portraitUrl'),
			grouped(f, 'century', ['name', 'birthYear', 'booksWritten'], { name: 'By century', kind: 'list', sorts: asc('birthYear') }),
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
		slug: 'book-places',
		label: 'Places',
		icon: 'lucide:map-pin',
		section: 'Books',
		collection: 'places',
		only: linked('books'),
		starters: (f) => [view(f, ['name', 'kind', 'country', 'books'], { name: 'All places', sorts: asc('name') })],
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
		collection: 'videos',
		only: (v) => v.source === 'YouTube',
		starters: (f) => [
			cards(view(f, ['name', 'thumbnail', 'channel', 'published'], { name: 'Gallery', kind: 'gallery', sorts: desc('published') }), 'thumbnail'),
			view(f, ['name', 'thumbnail', 'channel', 'published', 'minutes', 'views', 'likes', 'category', 'isShort'], { name: 'All videos', sorts: desc('published') }),
			cards(grouped(f, 'channel', ['name', 'thumbnail', 'published'], { name: 'By channel', kind: 'board', sorts: desc('published') }), 'thumbnail', 'cover', 's'),
			calendar(view(f, ['name'], { name: 'Calendar', kind: 'calendar', sorts: asc('published') }), 'published', 'channel'),
			view(f, ['name', 'thumbnail', 'channel', 'views', 'likes', 'comments'], { name: 'Most viewed', sorts: desc('views') }),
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
			view(f, ['name', 'avatar', 'handle', 'subscribers', 'videoCount', 'views', 'started', 'videos', 'playlists'], { name: 'All channels', sorts: desc('subscribers') }),
		],
	},
	{
		slug: 'playlists',
		label: 'Playlists',
		icon: 'lucide:list-video',
		section: 'YouTube',
		collection: 'playlists',
		// The ones whose videos the data has: the rest (other people's videos) have nothing to show.
		only: linked('videos'),
		starters: (f) => [
			cards(view(f, ['name', 'cover', 'channel', 'itemCount'], { name: 'Gallery', kind: 'gallery', sorts: desc('published') }), 'cover'),
			view(f, ['name', 'cover', 'channel', 'itemCount', 'published', 'videos'], { name: 'All playlists', sorts: desc('published') }),
			grouped(f, 'channel', ['name', 'itemCount'], { name: 'By channel', kind: 'board', sorts: desc('itemCount') }),
		],
	},
	{
		slug: 'playlist-items',
		label: 'Playlist items',
		icon: 'lucide:list-ordered',
		section: 'YouTube',
		collection: 'playlistItems',
		starters: (f) => [
			view(f, ['name', 'playlist', 'video', 'position', 'addedAt'], { name: 'All items', sorts: asc('position') }),
			grouped(f, 'playlist', ['video', 'position'], { name: 'By playlist', kind: 'list', sorts: asc('position') }),
		],
	},
	// Videos
	{
		slug: 'films',
		label: 'Films',
		icon: 'lucide:film',
		section: 'Videos',
		collection: 'videos',
		only: (v) => v.source !== 'YouTube',
		starters: (f) => [
			cards(view(f, ['name', 'thumbnail', 'published', 'minutes'], { name: 'Gallery', kind: 'gallery', sorts: asc('published') }), 'thumbnail'),
			view(f, ['name', 'thumbnail', 'published', 'minutes', 'directors', 'cast', 'source'], { name: 'All films', sorts: asc('published') }),
		],
	},
	{
		slug: 'film-people',
		label: 'Cast and crew',
		icon: 'lucide:users',
		section: 'Videos',
		collection: 'people',
		only: (v) => ['videosActed', 'videosDirected', 'videosWritten', 'videosProduced'].some((k) => linked(k)(v)),
		starters: (f) => [
			view(f, ['name', 'portraitUrl', 'roles', 'birthYear', 'deathYear', 'videosActed', 'videosDirected', 'videosWritten', 'videosProduced'], { name: 'Everyone', sorts: asc('name') }),
			grouped(f, 'roles', ['name', 'portraitUrl'], { name: 'By role', kind: 'board', sorts: asc('name') }),
			cards(view(f, ['name', 'portraitUrl', 'birthYear'], { name: 'Portraits', kind: 'gallery', sorts: asc('name'), filters: [{ id: 'f1', field: 'portraitUrl', op: 'filled' }] }), 'portraitUrl'),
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
			view(f, ['name', 'time', 'magnitude', 'depth', 'region', 'magType', 'type', 'status'], { name: 'All earthquakes', sorts: desc('time') }),
			view(f, ['name', 'time', 'magnitude', 'depth', 'region'], { name: 'Strongest', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'magnitude', op: '≥', value: 7 }] }),
			calendar(view(f, ['name', 'magnitude'], { name: 'Calendar', kind: 'calendar', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'magnitude', op: '≥', value: 6 }] }), 'time', 'magType'),
			grouped(f, 'type', ['name', 'time', 'magnitude'], { name: 'By type', kind: 'board', sorts: desc('magnitude'), filters: [{ id: 'f1', field: 'magnitude', op: '≥', value: 6 }] }),
		],
	},
	{
		slug: 'quake-places',
		label: 'Places',
		icon: 'lucide:map-pin',
		section: 'Earthquakes',
		collection: 'places',
		only: (v) => typeof v.earthquakeCount === 'number' && v.earthquakeCount > 0,
		also: ['earthquakes'],
		starters: (f) => [view(f, ['name', 'kind', 'country', 'earthquakeCount', 'population'], { name: 'All places', sorts: desc('earthquakeCount') })],
	},
]

export const bySlug = new Map(PAGES.map((p) => [p.slug, p]))

/** The hues an option can take: every one but gray and the near-grays, which read as no color. */
const OPTION_HUES: Hue[] = HUES.filter((h) => h !== 'gray' && h !== 'slate' && h !== 'brown')
/**
 * An option's hue, worked out from its id alone, so it is the same in every dataset and on every
 * load. The same sum as `hueOf` in @parasolui/views (a tag's color on a row's page), which this file
 * can't import: it runs in Node too, where that entry point's components don't load.
 */
export function optionHue(id: string): Hue {
	let h = 0
	for (const c of id.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0
	return OPTION_HUES[h % OPTION_HUES.length]
}

/** One collator for every comparison: `localeCompare` with options looks one up for each. */
const inOrder = new Intl.Collator(undefined, { numeric: true }).compare

/** A choice field's options: every value its rows hold, in order, each in its own hue (`optionHue`). */
export function choicesOf(rows: { values: Record<string, unknown> }[], f: Field): Choice[] {
	const seen = new Set<string>()
	for (const r of rows) {
		const v = r.values[f.id]
		for (const x of Array.isArray(v) ? v : v == null || v === '' ? [] : [v]) seen.add(String(x))
	}
	return [...seen].sort(inOrder).map((id) => ({ id, label: id, hue: optionHue(id) }))
}
