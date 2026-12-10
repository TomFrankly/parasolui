/**
 * The Collection example (pages/Collection.svelte): data views over data nobody edits. 400 works
 * from The Met's Open Access collection (CC0), served by the dev server (scripts/museum.mjs), as a
 * source with every editing ability off and no Delete. Favorite is the one value that changes,
 * through the rows' actions (Add to Favorites, Remove from Favorites), never by typing in a cell;
 * it's kept in this browser.
 *
 * It's where read-only views get tuned.
 */
import { persisted } from '@parasolui/ui/persisted.svelte'
import { museumJson, type MuseumTable } from './museum-json'
import { MemorySource, type MemoryRow } from '@parasolui/views/memory'
import { persistedViews } from '@parasolui/views/persisted-views'
import type { Hue } from '@parasolui/tokens/hues'
import { groupBy, makeView, type Choice, type Field, type ViewConfig } from '@parasolui/views/core'

/** A work's main picture, as the build writes it (its addresses already this dev server's). */
export type MuseumImage = { src: string; thumb: string; color?: string; width: number; height: number; title: string; page: string; source: string; credit: { name: string; license: string } }

export type Artwork = {
	name: string
	image: MuseumImage
	/** `artist:<id>`, `department:<slug>`, `tag:<slug>`: rows of the other tables. */
	artist: string | null
	department: string
	tags: string[]
	date: string | null
	year: number | null
	medium: string | null
	classification: string | null
	culture: string | null
	dimensions: string | null
	creditLine: string | null
	accession: string | null
	link: string
	pictures: number
}
type Named = { name: string }

/** Each department's hue. */
export const DEPARTMENT_HUES: Record<string, Hue> = {
	'the-american-wing': 'blue', 'ancient-west-asian-art': 'amber', 'arms-and-armor': 'slate', 'asian-art': 'red',
	'costume-institute': 'pink', 'drawings-and-prints': 'gray', 'egyptian-art': 'yellow', 'european-paintings': 'indigo',
	'european-sculpture-and-decorative-arts': 'violet', 'greek-and-roman-art': 'teal', 'islamic-art': 'green',
	'the-libraries': 'brown', 'medieval-art': 'purple', 'the-cloisters': 'lime', 'modern-and-contemporary-art': 'rose',
	'musical-instruments': 'orange', photographs: 'cyan', 'robert-lehman-collection': 'sky', 'the-michael-c-rockefeller-wing': 'amber',
}
/** When a work was made, from its year: each a choice, in time order. */
const CENTURIES: Choice[] = [
	{ id: 'bce', label: 'BCE' },
	{ id: '1-499', label: '1–499' },
	{ id: '500-1399', label: '500–1399' },
	...[14, 15, 16, 17, 18, 19].map((c) => ({ id: `${c}00s`, label: `${c}00s` })),
]
export function centuryOf(year: number | null): string | null {
	if (year == null) return null
	if (year < 1) return 'bce'
	if (year < 500) return '1-499'
	if (year < 1400) return '500-1399'
	return `${Math.min(19, Math.floor(year / 100))}00s`
}
/** Height, width and depth in centimeters, from the first "(… x … cm)" in a work's dimensions. */
export function sizeOf(dimensions: string | null): { height?: number; width?: number; depth?: number } {
	const m = /\(([\d.]+(?:\s*[x×]\s*[\d.]+)*)\s*cm\)/.exec(dimensions ?? '')
	if (!m) return {}
	const [height, width, depth] = m[1].split(/\s*[x×]\s*/).map(Number)
	return { height, width, depth }
}

const FIELDS: Field[] = (
	[
	{ id: 'name', name: 'Title', type: 'text', primary: true },
	{ id: 'year', name: 'Year', type: 'number' },
	{ id: 'thumb', name: 'Thumbnail', type: 'image' },
	{ id: 'image', name: 'Image', type: 'image', pageCover: true },
	{ id: 'department', name: 'Department', type: 'choice' },
	{ id: 'century', name: 'Century', type: 'choice', options: CENTURIES },
	{ id: 'artist', name: 'Artist', type: 'text' },
	{ id: 'date', name: 'Date', type: 'text' },
	{ id: 'medium', name: 'Medium', type: 'text' },
	{ id: 'favorite', name: 'Favorite', type: 'checkbox', icon: 'lucide:heart', note: 'Add to Favorites or Remove from Favorites, from the row’s menu' },
	{ id: 'area', name: 'Area', type: 'number', unit: 'cm²', computed: 'Its height times its width' },
	{ id: 'height', name: 'Height', type: 'number', unit: 'cm' },
	{ id: 'width', name: 'Width', type: 'number', unit: 'cm' },
	{ id: 'depth', name: 'Depth', type: 'number', unit: 'cm' },
	{ id: 'pictures', name: 'Images', type: 'number' },
	{ id: 'subjects', name: 'Subjects', type: 'multi' },
	{ id: 'classification', name: 'Classification', type: 'choice' },
	{ id: 'culture', name: 'Culture', type: 'choice' },
	{ id: 'dimensions', name: 'Dimensions', type: 'text' },
	{ id: 'creditLine', name: 'Credit line', type: 'text' },
	{ id: 'link', name: 'The Met', type: 'url' },
	] satisfies Field[] as Field[]
).map((f) => ({ ...f, readOnly: true, note: f.note ?? 'From The Met' }))

/** The choices a field's values use, sorted by name. */
function choicesOf(values: Iterable<string | null>, label: (v: string) => string = (v) => v, hue?: (v: string) => Hue | undefined): Choice[] {
	const seen = new Set<string>()
	for (const v of values) if (v) seen.add(v)
	return [...seen].map((id) => ({ id, label: label(id), ...(hue?.(id) ? { hue: hue(id) } : {}) })).sort((a, b) => a.label.localeCompare(b.label))
}
const after = (ref: string) => ref.slice(ref.indexOf(':') + 1)

function rowOf(id: string, a: Artwork, favorite: boolean, artists: Map<string, string>): MemoryRow {
	const size = sizeOf(a.dimensions)
	return {
		id,
		values: {
			name: a.name,
			year: a.year,
			// Cards and table cells draw the small copy (640px); a page's cover and the lightbox the large one.
			thumb: { src: a.image.thumb, color: a.image.color, title: a.name },
			image: a.image,
			department: after(a.department),
			century: centuryOf(a.year),
			artist: a.artist ? (artists.get(after(a.artist)) ?? null) : null,
			date: a.date,
			medium: a.medium,
			favorite,
			area: size.height && size.width ? Math.round(size.height * size.width) : null,
			height: size.height ?? null,
			width: size.width ?? null,
			depth: size.depth ?? null,
			pictures: a.pictures,
			subjects: a.tags.map(after),
			classification: a.classification,
			culture: a.culture,
			dimensions: a.dimensions,
			creditLine: a.creditLine,
			link: a.link,
		},
	}
}

/**
 * A source of rows that come from elsewhere: nothing in it can be typed, moved, added or deleted,
 * and it keeps no undo (its one change, Favorite, is an action with its own toast).
 */
class CollectionSource extends MemorySource {
	constructor(fields: Field[], rows: MemoryRow[]) {
		super(fields, rows)
		this.can = { edit: false, moveRows: false, editFields: false, undo: false, addRow: false }
		// No Delete: a view offers it only when the source has removeRows.
		Object.defineProperty(this, 'removeRows', { value: undefined })
	}
}

const favoriteIds = persisted<string[]>('parasol-catalog:museum-favorites', [], (v) => Array.isArray(v))

function starters(): ViewConfig[] {
	const show = (v: ViewConfig, ids: string[]) => {
		v.fields = [...ids.map((id) => ({ id, hidden: false })), ...FIELDS.filter((f) => !ids.includes(f.id)).map((f) => ({ id: f.id, hidden: true }))]
		return v
	}
	const field = (id: string) => FIELDS.find((f) => f.id === id) ?? null
	const byYear = [{ field: 'year', dir: 'asc' as const }]
	const all = show(makeView(FIELDS, { name: 'All artworks', sorts: byYear }), ['name', 'year', 'thumb', 'department', 'century', 'favorite', 'area', 'height', 'width', 'depth', 'pictures', 'classification'])
	const cards = show(makeView(FIELDS, { name: 'Gallery', kind: 'gallery', sorts: byYear }), ['name', 'image', 'year', 'department'])
	cards.gallery.cover = 'image'
	cards.gallery.fit = 'contain'
	const byCentury = show(makeView(FIELDS, { name: 'By century', kind: 'list', sorts: byYear }), ['name', 'thumb', 'year', 'department', 'medium', 'favorite'])
	byCentury.gallery.cover = 'thumb'
	groupBy(byCentury, field('century'))
	const board = show(makeView(FIELDS, { name: 'Largest by department', kind: 'board', sorts: [{ field: 'area', dir: 'desc' }] }), ['name', 'thumb', 'classification', 'area'])
	board.gallery.cover = 'thumb'
	board.gallery.fit = 'contain'
	groupBy(board, field('department'))
	const favorites = show(makeView(FIELDS, { name: 'Favorites', sorts: byYear, filters: [{ id: 'favorite', field: 'favorite', op: 'checked' }] }), ['name', 'year', 'thumb', 'department', 'century', 'area'])
	return [all, cards, byCentury, board, favorites]
}

class Collection {
	source = $state<CollectionSource | null>(null)
	/** Why there's no source: still loading, or the data isn't on this computer. */
	status = $state<'idle' | 'loading' | 'missing'>('idle')
	views = persistedViews('parasol-catalog:museum-views', () => FIELDS, starters)

	/** Fetches the data the first time the page is shown. */
	load() {
		if (this.status !== 'idle') return
		this.status = 'loading'
		Promise.all([
			museumJson<MuseumTable<Artwork>>('artworks.json'),
			museumJson<MuseumTable<Named>>('artists.json'),
			museumJson<MuseumTable<Named>>('departments.json'),
			museumJson<MuseumTable<Named>>('tags.json'),
		])
			.then(([works, artists, departments, tags]) => {
				const names = (t: MuseumTable<Named>) => new Map(t.rows.map((r) => [r.id, r.values.name]))
				const artistNames = names(artists)
				const departmentNames = names(departments)
				const tagNames = names(tags)
				const list = works.rows
				const fields = FIELDS.map((f) =>
					f.id === 'department'
						? { ...f, options: choicesOf(list.map((r) => after(r.values.department)), (d) => departmentNames.get(d) ?? d, (d) => DEPARTMENT_HUES[d]) }
						: f.id === 'subjects'
							? { ...f, options: choicesOf(list.flatMap((r) => r.values.tags.map(after)), (t) => tagNames.get(t) ?? t) }
							: f.id === 'classification' || f.id === 'culture'
								? { ...f, options: choicesOf(list.map((r) => r.values[f.id as 'classification' | 'culture'])) }
								: f,
				)
				const favorite = new Set(favoriteIds.current)
				this.source = new CollectionSource(fields, list.map((r) => rowOf(r.id, r.values, favorite.has(r.id), artistNames)))
			})
			.catch(() => (this.status = 'missing'))
	}

	/** Adds rows to Favorites or removes them: the one change the source takes, as an action. */
	setFavorite(rows: string[], on: boolean) {
		const s = this.source
		if (!s) return
		s.write(rows.map((row) => ({ row, field: 'favorite', value: on })), on ? 'Add to Favorites' : 'Remove from Favorites')
		s.past = []
		const set = new Set(favoriteIds.current)
		for (const r of rows) on ? set.add(r) : set.delete(r)
		favoriteIds.current = [...set]
	}

	isFavorite = (row: string) => this.source?.cell(row, 'favorite').value === true
	name = (row: string) => String(this.source?.cell(row, 'name').value ?? '')
	link = (row: string) => String(this.source?.cell(row, 'link').value ?? '')
}

export const collection = new Collection()
