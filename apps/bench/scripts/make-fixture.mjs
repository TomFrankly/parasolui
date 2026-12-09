/**
 * Writes the tiny test dataset in fixture/: a few rows per collection in the bench data's format
 * (index.json, manifest.json with sizes and SHA-256, artworks in two parts, earthquakes in columns),
 * with every link stored on both sides. Run it after changing a row here: `node apps/bench/scripts/make-fixture.mjs`.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), '../fixture')
const pic = (folder, id) => ({ src: `./data/media/${folder}/large/${id}.webp`, thumb: `./data/media/${folder}/thumb/${id}.webp`, width: 800, height: 600 })
const row = (id, values) => ({ id: String(id), values })

const artworks = [
	row(27992, { name: 'A Sunday on La Grande Jatte — 1884', image: pic('artworks', 27992), artists: ['person:Q34013'], dateDisplay: '1884–86', dateStart: 1884, century: 'century:18', place: 'place:Q90', styles: ['style:Q178459', 'style:Q166713'], subjects: ['subject:TM-1', 'subject:TM-3'], techniques: ['term:TM-10'], materials: ['term:TM-11'], artworkTypeTitle: 'Painting', departmentTitle: 'Painting and Sculpture of Europe', mediumDisplay: 'Oil on canvas', isOnView: true, description: '<p>Seurat’s <em>best-known</em> work.</p>', link: 'https://www.artic.edu/artworks/27992' }),
	row(80607, { name: 'The Bedroom', image: pic('artworks', 80607), artists: ['person:Q5582'], dateDisplay: '1889', dateStart: 1889, century: 'century:18', place: 'place:Q90', styles: ['style:Q166713'], subjects: ['subject:TM-3'], techniques: ['term:TM-10'], materials: ['term:TM-11'], artworkTypeTitle: 'Painting', departmentTitle: 'Painting and Sculpture of Europe', mediumDisplay: 'Oil on canvas', isOnView: true, link: 'https://www.artic.edu/artworks/80607' }),
	row(111628, { name: 'Nighthawks', image: pic('artworks', 111628), artists: ['person:Q203401'], dateDisplay: '1942', dateStart: 1942, century: 'century:19', place: 'place:Q30', styles: [], subjects: ['subject:TM-1'], techniques: ['term:TM-10'], materials: ['term:TM-11'], artworkTypeTitle: 'Painting', departmentTitle: 'Arts of the Americas', mediumDisplay: 'Oil on canvas', isOnView: true, link: 'https://www.artic.edu/artworks/111628' }),
	row(28560, { name: 'The Bay of Marseille', image: null, artists: [], dateDisplay: '1885', dateStart: 1885, century: 'century:18', place: 'place:Q90', styles: [], subjects: [], techniques: [], materials: [], artworkTypeTitle: 'Print', departmentTitle: 'Prints and Drawings', mediumDisplay: 'Lithograph', isOnView: false }),
]
const books = [
	row(1342, { name: 'Pride and Prejudice', cover: { src: './data/media/books/cover/1342.webp' }, authors: ['person:Q36322'], century: 'century:18', subjects: ['subject:lcsh-courtship', 'subject:TM-3'], places: ['place:Q21'], bookshelves: ['Classics'], languages: ['en'], issued: '1998-06-01', downloads: 60000, words: 120000, readingLevel: 'High school', readingEase: 70, summary: 'A novel of manners.', link: 'https://www.gutenberg.org/ebooks/1342' }),
	row(2701, { name: 'Moby Dick', cover: null, authors: ['person:Q4985'], century: 'century:18', subjects: ['subject:lcsh-whaling'], places: [], bookshelves: ['Classics', 'Sea stories'], languages: ['en'], issued: '2001-07-01', downloads: 40000, words: 210000, readingLevel: 'College-level', readingEase: 55, link: 'https://www.gutenberg.org/ebooks/2701' }),
	row(84, { name: 'Frankenstein', cover: null, authors: [], century: 'century:18', subjects: ['subject:lcsh-courtship'], places: [], bookshelves: [], languages: ['en', 'fr'], issued: '1993-10-01', downloads: 50000, words: 75000, readingLevel: 'High school', readingEase: 60 }),
]
const yt = (id, name, channel, published, extra = {}) =>
	row(id, { name, source: 'YouTube', channel: 'channel:UC1', channelName: channel, channelHandle: '@example', published, durationSeconds: 600, views: 1000, likes: 50, comments: 5, tags: ['notion'], category: 'Education', isShort: false, hasCaptions: true, thumbnail: pic('videos', id), youtubeId: id, link: `https://www.youtube.com/watch?v=${id}`, century: 'century:20', creator: 'person:yt-thomas', playlists: [], ...extra })
const videos = [
	yt('jNQXAC9IVRw', 'Me at the zoo', 'Example Channel', '2005-04-23T00:00:00Z', { playlists: ['playlist:PL1'] }),
	yt('dQw4w9WgXcQ', 'A second video', 'Example Channel', '2009-10-25T00:00:00Z', { views: 2000, playlists: ['playlist:PL1'] }),
	row('disorder_in_the_court', { name: 'Disorder in the Court', source: 'Internet Archive', published: '1936-01-01', durationSeconds: 997, category: 'Film', isShort: false, thumbnail: pic('videos', 'disorder_in_the_court'), video: { src: './data/media/videos/file/disorder_in_the_court.mp4', poster: './data/media/videos/large/disorder_in_the_court.webp' }, cast: ['person:Q924567'], directors: [], century: 'century:19', link: 'https://archive.org/details/disorder_in_the_court' }),
]
const channels = [row('UC1', { name: 'Example Channel', handle: '@example', avatar: 'https://yt3.ggpht.com/example.jpg', subscribers: 1000, videoCount: 2, views: 3000, started: '2005-04-01T00:00:00Z', country: 'US', creator: 'person:yt-thomas', videos: ['video:jNQXAC9IVRw', 'video:dQw4w9WgXcQ'], playlists: ['playlist:PL1'], link: 'https://www.youtube.com/@example' })]
const playlists = [row('PL1', { name: 'Firsts', channel: 'channel:UC1', published: '2010-01-01T00:00:00Z', itemCount: 2, videos: ['video:jNQXAC9IVRw', 'video:dQw4w9WgXcQ'], playlistItems: ['playlist-item:PL1-0', 'playlist-item:PL1-1'] })]
const playlistItems = [
	row('PL1-0', { name: 'Firsts · #1', playlist: 'playlist:PL1', video: 'video:jNQXAC9IVRw', position: 0, addedAt: '2010-01-01T00:00:00Z' }),
	row('PL1-1', { name: 'Firsts · #2', playlist: 'playlist:PL1', video: 'video:dQw4w9WgXcQ', position: 1, addedAt: '2010-01-02T00:00:00Z' }),
]
const people = [
	row('Q34013', { name: 'Georges Seurat', roles: ['role:artist'], birthYear: 1859, deathYear: 1891, century: 'century:18', birthPlace: 'place:Q90', nationality: ['place:Q142'], movements: ['style:Q178459'], artworks: ['artwork:27992'] }),
	row('Q5582', { name: 'Vincent van Gogh', roles: ['role:artist'], birthYear: 1853, deathYear: 1890, century: 'century:18', movements: ['style:Q166713'], artworks: ['artwork:80607'], portraitUrl: 'https://commons.wikimedia.org/wiki/Special:FilePath/Van_Gogh.jpg' }),
	row('Q203401', { name: 'Edward Hopper', roles: ['role:artist'], birthYear: 1882, deathYear: 1967, century: 'century:19', nationality: ['place:Q30'], artworks: ['artwork:111628'] }),
	row('Q36322', { name: 'Jane Austen', roles: ['role:author'], birthYear: 1775, deathYear: 1817, century: 'century:17', booksWritten: ['book:1342'] }),
	row('Q4985', { name: 'Herman Melville', roles: ['role:author'], birthYear: 1819, deathYear: 1891, century: 'century:18', nationality: ['place:Q30'], booksWritten: ['book:2701'] }),
	row('Q924567', { name: 'Larry Fine', roles: ['role:actor'], birthYear: 1902, deathYear: 1975, century: 'century:19', videosActed: ['video:disorder_in_the_court'] }),
	row('yt-thomas', { name: 'Example Creator', roles: ['role:creator'], channels: ['channel:UC1'], videosCreated: ['video:jNQXAC9IVRw', 'video:dQw4w9WgXcQ'] }),
]
const roles = [
	row('artist', { name: 'Artist', count: 3, people: ['person:Q34013', 'person:Q5582', 'person:Q203401'] }),
	row('author', { name: 'Author', count: 2, people: ['person:Q36322', 'person:Q4985'] }),
	row('actor', { name: 'Actor', count: 1, people: ['person:Q924567'] }),
	row('creator', { name: 'Creator', count: 1, people: ['person:yt-thomas'] }),
]
const places = [
	row('Q90', { name: 'Paris', kind: 'city', country: 'place:Q142', population: 2100000, artworks: ['artwork:27992', 'artwork:80607', 'artwork:28560'], peopleBorn: ['person:Q34013'], earthquakeCount: 0 }),
	row('Q142', { name: 'France', kind: 'country', nationals: ['person:Q34013'], earthquakeCount: 0 }),
	row('Q30', { name: 'United States', kind: 'country', artworks: ['artwork:111628'], nationals: ['person:Q203401', 'person:Q4985'], earthquakeCount: 0 }),
	row('Q21', { name: 'England', kind: 'country', books: ['book:1342'], earthquakeCount: 0 }),
	row('Q800', { name: 'Costa Rica', kind: 'country', earthquakes: ['earthquake:eq1', 'earthquake:eq3'], earthquakeCount: 2 }),
]
const styles = [
	row('Q178459', { name: 'Pointillism', artworks: ['artwork:27992'], people: ['person:Q34013'] }),
	row('Q166713', { name: 'Post-Impressionism', artworks: ['artwork:27992', 'artwork:80607'], people: ['person:Q5582'] }),
	row('Q1', { name: 'A style with no artworks', artworks: [], people: [] }),
]
const subjects = [
	row('TM-1', { name: 'cityscapes', artworks: ['artwork:27992', 'artwork:111628'], books: [] }),
	row('TM-3', { name: 'people', artworks: ['artwork:27992', 'artwork:80607'], books: ['book:1342'] }),
	row('lcsh-courtship', { name: 'Courtship -- Fiction', artworks: [], books: ['book:1342', 'book:84'] }),
	row('lcsh-whaling', { name: 'Whaling -- Fiction', artworks: [], books: ['book:2701'] }),
]
const terms = [
	row('TM-10', { name: 'oil painting', kind: 'Technique', artworksByTechnique: ['artwork:27992', 'artwork:80607', 'artwork:111628'] }),
	row('TM-11', { name: 'oil paint (paint)', kind: 'Material', artworksByMaterial: ['artwork:27992', 'artwork:80607', 'artwork:111628'] }),
]
const centuries = [
	row(17, { name: '18th century', number: 18, start: 1700, end: 1799, artworks: [], books: [], people: ['person:Q36322'] }),
	row(18, { name: '19th century', number: 19, start: 1800, end: 1899, artworks: ['artwork:27992', 'artwork:80607', 'artwork:28560'], books: ['book:1342', 'book:2701', 'book:84'], people: ['person:Q34013', 'person:Q5582', 'person:Q4985'] }),
	row(19, { name: '20th century', number: 20, start: 1900, end: 1999, artworks: ['artwork:111628'], books: [], videos: ['video:disorder_in_the_court'], people: ['person:Q203401', 'person:Q924567'] }),
	row(20, { name: '21st century', number: 21, start: 2000, end: 2099, artworks: [], books: [], videos: ['video:jNQXAC9IVRw', 'video:dQw4w9WgXcQ'] }),
]
const quakes = [
	['eq1', 'M 7.6 · Costa Rica', '2012-09-05T14:42:00Z', 7.6, 40, 'Costa Rica', 'place:Q800'],
	['eq2', 'M 5.1 · Alaska', '2020-01-01T00:00:00Z', 5.1, 10, 'Alaska', null],
	['eq3', 'M 6.2 · Costa Rica', '2021-03-03T00:00:00Z', 6.2, 20, 'Costa Rica', 'place:Q800'],
	['eq4', 'M 3.0 · California', '2022-06-06T00:00:00Z', 3.0, 5, 'California', null],
	['eq5', 'M 8.2 · Chile', '2014-04-01T23:46:00Z', 8.2, 25, 'Chile', null],
]
const columns = (list, offset) => ({
	offset,
	count: list.length,
	columns: {
		id: list.map((q) => q[0]),
		name: list.map((q) => q[1]),
		time: list.map((q) => q[2]),
		magnitude: list.map((q) => q[3]),
		depth: list.map((q) => q[4]),
		region: list.map((q) => q[5]),
		place: list.map((q) => q[6]),
		type: list.map(() => 'earthquake'),
	},
})

rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, 'artworks'), { recursive: true })
mkdirSync(join(out, 'earthquakes'), { recursive: true })
const written = []
const write = (path, data) => {
	const bytes = Buffer.from(JSON.stringify(data, null, '\t') + '\n')
	writeFileSync(join(out, path), bytes)
	written.push({ path, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
}
const single = { books, videos, channels, playlists, roles, playlistItems, people, places, styles, subjects, terms, centuries }
const kinds = { artworks: 'artwork', books: 'book', videos: 'video', channels: 'channel', playlists: 'playlist', roles: 'role', playlistItems: 'playlist-item', people: 'person', places: 'place', styles: 'style', subjects: 'subject', terms: 'term', centuries: 'century', earthquakes: 'earthquake' }
const files = {}
const counts = {}
write('artworks/part-000.json', { rows: artworks.slice(0, 2) })
write('artworks/part-001.json', { rows: artworks.slice(2) })
files.artworks = { format: 'rows', parts: ['artworks/part-000.json', 'artworks/part-001.json'] }
counts.artworks = artworks.length
for (const [key, rows] of Object.entries(single)) {
	write(`${key}.json`, { rows })
	files[key] = { format: 'rows', path: `${key}.json` }
	counts[key] = rows.length
}
write('earthquakes/part-000.json', columns(quakes.slice(0, 3), 0))
write('earthquakes/part-001.json', columns(quakes.slice(3), 3))
files.earthquakes = { format: 'columns', parts: ['earthquakes/part-000.json', 'earthquakes/part-001.json'] }
counts.earthquakes = quakes.length
write('index.json', { version: 'bench fixture', counts, kinds, files })
writeFileSync(join(out, 'manifest.json'), JSON.stringify({ version: 'bench fixture', entries: written }, null, '\t') + '\n')
