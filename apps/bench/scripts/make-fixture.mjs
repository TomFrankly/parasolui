// Writes fixture/ in bench v2's layout (bench-v2.mjs); run it after changing a row here.
// Each relation is stored on its `a` side only (RELATIONS): the app works out the other side.
import { rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PAGE_TEXT, UNSHOWN, writeBench } from './bench-v2.mjs'

const out = join(dirname(fileURLToPath(import.meta.url)), '../fixture')
const pic = (folder, id) => ({ src: `./data/media/${folder}/large/${id}.webp`, thumb: `./data/media/${folder}/thumb/${id}.webp`, width: 800, height: 600, color: '#8a7560' })
const row = (id, values) => ({ id: String(id), values })

const artworks = [
	row(27992, { name: 'A Sunday on La Grande Jatte — 1884', image: pic('artworks', 27992), artists: ['person:Q34013'], dateDisplay: '1884–86', dateStart: 1884, century: 'century:18', place: 'place:Q90', styles: ['style:Q178459', 'style:Q166713'], subjects: ['subject:TM-1', 'subject:TM-3'], techniques: ['term:TM-10'], materials: ['term:TM-11'], artworkTypeTitle: 'Painting', departmentTitle: 'Painting and Sculpture of Europe', mediumDisplay: 'Oil on canvas', isOnView: true, description: '<p>Seurat’s <em>best-known</em> work.</p>', exhibitionHistory: 'Paris, Eighth Impressionist Exhibition, 1886.\n\nNew York, <em>Seurat</em>, 1958.', link: 'https://www.artic.edu/artworks/27992' }),
	row(80607, { name: 'The Bedroom', image: pic('artworks', 80607), artists: ['person:Q5582'], dateDisplay: '1889', dateStart: 1889, century: 'century:18', place: 'place:Q90', styles: ['style:Q166713'], subjects: ['subject:TM-3'], techniques: ['term:TM-10'], materials: ['term:TM-11'], artworkTypeTitle: 'Painting', departmentTitle: 'Painting and Sculpture of Europe', mediumDisplay: 'Oil on canvas', isOnView: true, link: 'https://www.artic.edu/artworks/80607' }),
	row(111628, { name: 'Nighthawks', image: pic('artworks', 111628), artists: ['person:Q203401'], dateDisplay: '1942', dateStart: 1942, century: 'century:19', place: 'place:Q30', styles: [], subjects: ['subject:TM-1'], techniques: ['term:TM-10'], materials: ['term:TM-11'], artworkTypeTitle: 'Painting', departmentTitle: 'Arts of the Americas', mediumDisplay: 'Oil on canvas', isOnView: true, link: 'https://www.artic.edu/artworks/111628' }),
	row(28560, { name: 'The Bay of Marseille', image: null, artists: [], dateDisplay: '1885', dateStart: 1885, century: 'century:18', place: 'place:Q90', styles: [], subjects: [], techniques: [], materials: [], artworkTypeTitle: 'Print', departmentTitle: 'Prints and Drawings', mediumDisplay: 'Lithograph', isOnView: false }),
]
const books = [
	row(1342, { name: 'Pride and Prejudice', cover: { src: './data/media/books/cover/1342.webp', color: '#c9b48f' }, authors: ['person:Q36322'], century: 'century:18', subjects: ['subject:lcsh-courtship', 'subject:TM-3'], places: ['place:Q21'], bookshelves: ['Classics'], languages: ['en'], issued: '1998-06-01', downloads: 60000, words: 120000, readingLevel: 'High school', readingEase: 70, summary: 'A novel of manners.', excerpt: 'It is a truth universally acknowledged…', link: 'https://www.gutenberg.org/ebooks/1342' }),
	row(2701, { name: 'Moby Dick', cover: null, authors: ['person:Q4985'], century: 'century:18', subjects: ['subject:lcsh-whaling'], places: [], bookshelves: ['Classics', 'Sea stories'], languages: ['en'], issued: '2001-07-01', downloads: 40000, words: 210000, readingLevel: 'College-level', readingEase: 55, link: 'https://www.gutenberg.org/ebooks/2701' }),
	row(84, { name: 'Frankenstein', cover: null, authors: [], century: 'century:18', subjects: ['subject:lcsh-courtship'], places: [], bookshelves: [], languages: ['en', 'fr'], issued: '1993-10-01', downloads: 50000, words: 75000, readingLevel: 'High school', readingEase: 60 }),
]
const yt = (id, name, channel, published, extra = {}) =>
	row(id, { name, source: 'YouTube', channel: 'channel:UC1', channelName: channel, channelHandle: '@example', published, durationSeconds: 600, views: 1000, likes: 50, comments: 5, tags: ['example'], category: 'Education', isShort: false, hasCaptions: true, thumbnail: pic('videos', id), youtubeId: id, link: `https://www.youtube.com/watch?v=${id}`, century: 'century:20', creator: 'person:creator-1', ...extra })
const videos = [
	yt('jNQXAC9IVRw', 'Me at the zoo', 'Example Channel', '2005-04-23T00:00:00Z', { description: 'The first video on YouTube.' }),
	yt('dQw4w9WgXcQ', 'A second video', 'Example Channel', '2009-10-25T00:00:00Z', { views: 2000 }),
	row('disorder_in_the_court', { name: 'Disorder in the Court', source: 'Internet Archive', published: '1936-01-01', durationSeconds: 997, category: 'Film', isShort: false, thumbnail: pic('videos', 'disorder_in_the_court'), video: { src: './data/media/videos/file/disorder_in_the_court.mp4', poster: './data/media/videos/large/disorder_in_the_court.webp' }, cast: ['person:Q924567'], directors: [], century: 'century:19', link: 'https://archive.org/details/disorder_in_the_court' }),
]
const channels = [row('UC1', { name: 'Example Channel', handle: '@example', avatar: 'https://yt3.ggpht.com/example.jpg', subscribers: 1000, videoCount: 2, views: 3000, started: '2005-04-01T00:00:00Z', country: 'US', creator: 'person:creator-1', link: 'https://www.youtube.com/@example' })]
const playlists = [row('PL1', { name: 'Firsts', channel: 'channel:UC1', published: '2010-01-01T00:00:00Z', itemCount: 2, videos: ['video:jNQXAC9IVRw', 'video:dQw4w9WgXcQ'] })]
const playlistItems = [
	row('PL1-0', { name: 'Firsts · #1', playlist: 'playlist:PL1', video: 'video:jNQXAC9IVRw', position: 0, addedAt: '2010-01-01T00:00:00Z' }),
	row('PL1-1', { name: 'Firsts · #2', playlist: 'playlist:PL1', video: 'video:dQw4w9WgXcQ', position: 1, addedAt: '2010-01-02T00:00:00Z' }),
]
const people = [
	row('Q34013', { name: 'Georges Seurat', roles: ['role:artist'], birthYear: 1859, deathYear: 1891, century: 'century:18', birthPlace: 'place:Q90', nationality: ['place:Q142'], movements: ['style:Q178459'] }),
	row('Q5582', { name: 'Vincent van Gogh', roles: ['role:artist'], birthYear: 1853, deathYear: 1890, century: 'century:18', movements: ['style:Q166713'], portraitUrl: 'https://commons.wikimedia.org/wiki/Special:FilePath/Van_Gogh.jpg' }),
	row('Q203401', { name: 'Edward Hopper', roles: ['role:artist'], birthYear: 1882, deathYear: 1967, century: 'century:19', nationality: ['place:Q30'] }),
	row('Q36322', { name: 'Jane Austen', roles: ['role:author'], birthYear: 1775, deathYear: 1817, century: 'century:17' }),
	row('Q4985', { name: 'Herman Melville', roles: ['role:author'], birthYear: 1819, deathYear: 1891, century: 'century:18', nationality: ['place:Q30'] }),
	row('Q924567', { name: 'Larry Fine', roles: ['role:actor'], birthYear: 1902, deathYear: 1975, century: 'century:19' }),
	row('creator-1', { name: 'Example Creator', roles: ['role:creator'] }),
]
const roles = [row('artist', { name: 'Artist', count: 3 }), row('author', { name: 'Author', count: 2 }), row('actor', { name: 'Actor', count: 1 }), row('creator', { name: 'Creator', count: 1 })]
// earthquakeCount is stored: the Earthquakes section's Places page lists the places with earthquakes before they load.
const places = [
	row('Q90', { name: 'Paris', kind: 'city', country: 'place:Q142', population: 2100000, earthquakeCount: 0 }),
	row('Q142', { name: 'France', kind: 'country', earthquakeCount: 0 }),
	row('Q30', { name: 'United States', kind: 'country', earthquakeCount: 0 }),
	row('Q21', { name: 'England', kind: 'country', earthquakeCount: 0 }),
	row('Q800', { name: 'Costa Rica', kind: 'country', earthquakeCount: 2 }),
]
const styles = [row('Q178459', { name: 'Pointillism' }), row('Q166713', { name: 'Post-Impressionism' }), row('Q1', { name: 'A style with no artworks' })]
const subjects = [row('TM-1', { name: 'cityscapes' }), row('TM-3', { name: 'people' }), row('lcsh-courtship', { name: 'Courtship -- Fiction' }), row('lcsh-whaling', { name: 'Whaling -- Fiction' })]
const terms = [row('TM-10', { name: 'oil painting', kind: 'Technique' }), row('TM-11', { name: 'oil paint (paint)', kind: 'Material' })]
const centuries = [
	row(17, { name: '18th century', number: 18, start: 1700, end: 1799 }),
	row(18, { name: '19th century', number: 19, start: 1800, end: 1899 }),
	row(19, { name: '20th century', number: 20, start: 1900, end: 1999 }),
	row(20, { name: '21st century', number: 21, start: 2000, end: 2099 }),
]
const quakes = [
	['eq1', 'M 7.6 · Costa Rica', '2012-09-05T14:42:00Z', 7.6, 40, 'Costa Rica', 'place:Q800'],
	['eq2', 'M 5.1 · Alaska', '2020-01-01T00:00:00Z', 5.1, 10, 'Alaska', null],
	['eq3', 'M 6.2 · Costa Rica', '2021-03-03T00:00:00Z', 6.2, 20, 'Costa Rica', 'place:Q800'],
	['eq4', 'M 3.0 · California', '2022-06-06T00:00:00Z', 3.0, 5, 'California', null],
	['eq5', 'M 8.2 · Chile', '2014-04-01T23:46:00Z', 8.2, 25, 'Chile', null],
].map(([id, name, time, magnitude, depth, region, place]) => row(id, { name, time, magnitude, depth, region, place, type: 'earthquake' }))

const rel = (a, af, b, bf) => ({ a, af, b, bf })
/** The bench's relations between the collections here, as bench v2's index.json lists them. */
const RELATIONS = [
	rel('artworks', 'artists', 'people', 'artworks'),
	rel('artworks', 'styles', 'styles', 'artworks'),
	rel('artworks', 'subjects', 'subjects', 'artworks'),
	rel('artworks', 'techniques', 'terms', 'artworksByTechnique'),
	rel('artworks', 'materials', 'terms', 'artworksByMaterial'),
	rel('artworks', 'place', 'places', 'artworks'),
	rel('artworks', 'century', 'centuries', 'artworks'),
	rel('books', 'authors', 'people', 'booksWritten'),
	rel('books', 'subjects', 'subjects', 'books'),
	rel('books', 'places', 'places', 'books'),
	rel('books', 'century', 'centuries', 'books'),
	rel('videos', 'creator', 'people', 'videosCreated'),
	rel('videos', 'cast', 'people', 'videosActed'),
	rel('videos', 'directors', 'people', 'videosDirected'),
	rel('videos', 'century', 'centuries', 'videos'),
	rel('playlists', 'videos', 'videos', 'playlists'),
	rel('videos', 'channel', 'channels', 'videos'),
	rel('playlists', 'channel', 'channels', 'playlists'),
	rel('channels', 'creator', 'people', 'channels'),
	rel('people', 'roles', 'roles', 'people'),
	rel('people', 'birthPlace', 'places', 'peopleBorn'),
	rel('people', 'nationality', 'places', 'nationals'),
	rel('people', 'movements', 'styles', 'people'),
	rel('people', 'century', 'centuries', 'people'),
	rel('places', 'country', 'places', 'within'),
	rel('playlistItems', 'playlist', 'playlists', 'playlistItems'),
	rel('playlistItems', 'video', 'videos', 'playlistItems'),
	rel('earthquakes', 'place', 'places', 'earthquakes'),
]
const kinds = { artworks: 'artwork', books: 'book', videos: 'video', channels: 'channel', playlists: 'playlist', roles: 'role', playlistItems: 'playlist-item', people: 'person', places: 'place', styles: 'style', subjects: 'subject', terms: 'term', centuries: 'century', earthquakes: 'earthquake' }
const collections = Object.fromEntries(Object.entries({ artworks, books, videos, channels, playlists, roles, playlistItems, people, places, styles, subjects, terms, centuries }).map(([k, rows]) => [k, { format: 'rows', rows }]))
collections.earthquakes = { format: 'columns', rows: quakes, fields: ['id', 'name', 'time', 'magnitude', 'depth', 'region', 'place', 'type'] }

rmSync(out, { recursive: true, force: true })
// Small parts and page-text files, so the fixture has more than one of each.
writeBench(out, { version: 'bench fixture', kinds, relations: RELATIONS, collections, pageText: PAGE_TEXT, drop: UNSHOWN, partRows: { artworks: 2, earthquakes: 3 }, textRows: 2, pretty: true })
