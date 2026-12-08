/**
 * Artworks as icons: two icon sources of the catalog's own, to show an app adds sources to the
 * IconPicker the way it adds them to any SourceBrowser. The pictures are the Collection example's
 * (scripts/museum.mjs serves 400 public-domain works from The Met on this dev server):
 *
 * - `artworkIcons` (Artworks): each work's thumbnail, which fills an icon's square as the wiki's own
 *   page icons do.
 * - `pixelArtIcons` (Pixel art): each work as a 32 × 32 mosaic, pixel art (`pixelArt`, so they're
 *   drawn without smoothing).
 *
 * Searched by title, artist, year and accession number, a page of 96 at a time, so the grid loads
 * more as you scroll; grouped by department while nothing is typed. main.ts sets them with the app's
 * icon sources, so every IconPicker offers them and `isPixelArt` knows the mosaics.
 *
 * Their menu shows what a source can add: "Open on The Met" (`link`), Copy attribution (`credit`)
 * and an action of its own, Copy accession number.
 *
 * A pick is a picture icon: { type: 'picture', src: '/__catalog/museum/media/436535-0-thumb.webp', title: 'Wheat Field with Cypresses' }.
 */
import type { IconItem, IconSource } from '@parasolui/ui/icon-value'
// From their own files, not the source-browser index, which brings the browser's components into the window's chunk.
import { copyText } from '@parasolui/ui/source-browser/actions'
import { searchNames } from '@parasolui/ui/source-browser/find'
import { localPages, once, type BrowseGroup } from '@parasolui/ui/source-browser/model'
import { MUSEUM, museumJson, type MuseumTable } from './museum-json'
import type { Artwork } from './museum.svelte'

type Entry = { id: string; name: string; words: string[]; tags: string[]; title: string; department: string; thumb: string; accession: string; link: string; artist: string | null }
let all: Entry[] = []
const byId = new Map<string, Entry>()

const idOf = (it: IconItem) => /\/(?:media|mosaic)\/(\d+)[-.]/.exec(it.value.type === 'picture' ? it.value.src : '')?.[1]
const entryOf = (it: IconItem) => byId.get(idOf(it) ?? '')
const after = (ref: string) => ref.slice(ref.indexOf(':') + 1)

const loadAll = once(async (signal?: AbortSignal) => {
	let tables: [MuseumTable<Artwork>, MuseumTable<{ name: string }>, MuseumTable<{ name: string }>]
	try {
		tables = await Promise.all([museumJson<MuseumTable<Artwork>>('artworks.json'), museumJson<MuseumTable<{ name: string }>>('artists.json'), museumJson<MuseumTable<{ name: string }>>('departments.json')])
	} catch (e) {
		if (signal?.aborted) throw e
		throw new Error('The museum data isn’t on this machine. See apps/catalog/scripts/museum/fetch.mjs.')
	}
	const [works, artists, departments] = tables
	const artistName = new Map(artists.rows.map((r) => [r.id, r.values.name]))
	const departmentName = new Map(departments.rows.map((r) => [r.id, r.values.name]))
	all = works.rows
		.map(({ id, values: a }) => {
			const artist = a.artist ? (artistName.get(after(a.artist)) ?? null) : null
			return {
				id,
				name: a.name,
				words: [...a.name.toLowerCase().split(/\s+/), ...(artist?.toLowerCase().split(/\s+/) ?? []), ...(a.year != null ? [String(a.year)] : []), ...(a.accession ? [a.accession.toLowerCase()] : [])],
				tags: [a.classification ?? '', a.culture ?? ''].filter(Boolean).map((t) => t.toLowerCase()),
				title: a.name,
				department: departmentName.get(after(a.department)) ?? after(a.department),
				thumb: a.image.thumb,
				accession: a.accession ?? '',
				link: a.link,
				artist,
			}
		})
		.sort((x, y) => x.department.localeCompare(y.department) || x.title.localeCompare(y.title))
	byId.clear()
	for (const e of all) byId.set(e.id, e)
})

/** One of the two sources: each work's thumbnail, or its mosaic. */
function artworkSource(o: { id: string; name: string; short?: string; icon: string; picture: (e: Entry) => string; owns: string; pixelArt?: boolean }): IconSource {
	const item = (e: Entry): IconItem => ({ value: { type: 'picture', src: o.picture(e), title: e.title }, label: e.title })
	return {
		id: o.id,
		name: o.name,
		short: o.short,
		icon: o.icon,
		local: true,
		pixelArt: o.pixelArt,
		owns: (key) => key.startsWith(`picture:${MUSEUM}/${o.owns}/`),
		link: (it) => entryOf(it)?.link,
		linkName: 'The Met',
		credit: (it) => {
			const e = entryOf(it)
			return { title: e?.title, author: e?.artist ?? undefined, source: 'The Metropolitan Museum of Art', license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', url: e?.link }
		},
		actions: [
			{
				id: 'artwork.copyAccession',
				label: 'Copy accession number',
				icon: 'lucide:hash',
				section: 'copy',
				run: async (it, c) => {
					const n = entryOf(it)?.accession ?? ''
					c.say(n && (await copyText(n)) ? `Copied ${n}` : 'Couldn’t copy the number')
				},
			},
		],
		load: loadAll,
		search: localPages((query): BrowseGroup<IconItem>[] => {
			const found = searchNames(all, query)
			if (query) return found.length ? [{ id: 'found', items: found.map(item) }] : []
			const groups: BrowseGroup<IconItem>[] = []
			for (const e of found) {
				if (groups.at(-1)?.label !== e.department) groups.push({ id: `department-${groups.length}`, label: e.department, items: [] })
				groups.at(-1)!.items.push(item(e))
			}
			return groups
		}, 96),
	}
}

export const artworkIcons = artworkSource({ id: 'artworks', name: 'Artworks', icon: 'lucide:frame', picture: (e) => e.thumb, owns: 'media' })
export const pixelArtIcons = artworkSource({ id: 'pixel-art', name: 'Pixel art', short: 'Pixels', icon: 'lucide:blocks', picture: (e) => `${MUSEUM}/mosaic/${e.id}.png`, owns: 'mosaic', pixelArt: true })
