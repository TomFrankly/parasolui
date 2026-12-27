import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { flushSync } from 'svelte'
import { DATA, Store } from './data.svelte'
import { filesOf, parseRows, sha256, type Index, type Manifest } from './bench-files'
import { backLinks } from './relations'
import { byKey, PAGES } from './schema'

const fixture = (f: string) => readFileSync(join(import.meta.dirname, '../../fixture', f), 'utf8')

/** The fixture as the app fetches it, with `failing` files answering 500 until they're taken out. */
function serve(files: Map<string, string>, failing = new Set<string>()) {
	const asked: string[] = []
	vi.stubGlobal('fetch', async (url: string) => {
		const file = url.slice(DATA.length + 1)
		asked.push(file)
		const body = files.get(file)
		if (failing.has(file) || body == null) return new Response('', { status: failing.has(file) ? 500 : 404 })
		return new Response(body)
	})
	return asked
}

const v2 = () => {
	const index = JSON.parse(fixture('index.json')) as Index
	const files = new Map<string, string>([['manifest.json', fixture('manifest.json')], ['index.json', fixture('index.json')]])
	for (const [key, f] of Object.entries(index.files)) for (const path of [...filesOf(index, key), ...(f.pageText?.parts ?? [])]) files.set(path, fixture(path))
	return files
}

/** The fixture in bench v1's layout: both sides of each relation, and the page text in the rows. */
async function v1() {
	const index = JSON.parse(fixture('index.json')) as Index
	const all = new Map(Object.keys(index.files).map((k) => [k, filesOf(index, k).flatMap((f) => parseRows(f, fixture(f)))]))
	for (const [key, byRow] of backLinks(all, index.relations!, index.kinds!)) for (const r of all.get(key)!) Object.assign(r.values, byRow.get(r.id))
	const files = new Map<string, string>()
	const v1Index: Index = { ...index, files: {} }
	delete v1Index.relations
	for (const [key, f] of Object.entries(index.files)) {
		for (const part of f.pageText?.parts ?? []) {
			const text = JSON.parse(fixture(part)) as { rows: Record<string, Record<string, unknown>> }
			for (const r of all.get(key)!) Object.assign(r.values, text.rows[r.id])
		}
		const rows = all.get(key)!
		const path = `${key}.json`
		const columns = f.format === 'columns' ? Object.keys((JSON.parse(fixture(filesOf(index, key)[0])) as { columns: object }).columns) : []
		const byColumn = () => Object.fromEntries(columns.map((c) => [c, rows.map((r) => (c === 'id' ? r.id : (r.values[c] ?? null)))]))
		files.set(path, JSON.stringify(f.format === 'columns' ? { offset: 0, count: rows.length, columns: byColumn() } : { rows }))
		v1Index.files[key] = { format: f.format, path }
	}
	const entries: Manifest['entries'] = []
	for (const [path, body] of files) {
		const bytes = new TextEncoder().encode(body).buffer as ArrayBuffer
		entries.push({ path, size: bytes.byteLength, sha256: await sha256(bytes) })
	}
	files.set('index.json', JSON.stringify(v1Index))
	files.set('manifest.json', JSON.stringify({ version: 'bench v1', entries }))
	return files
}

const page = (slug: string) => PAGES.find((p) => p.slug === slug)!
const words = (doc: unknown) => ((doc as { content?: { content?: { text?: string }[] }[] } | null)?.content ?? []).map((n) => n.content?.map((t) => t.text).join('') ?? '').filter(Boolean)
/** Waits for what a fetch started without being awaited (page text) to arrive. */
const until = (check: () => void) =>
	vi.waitFor(() => {
		flushSync()
		check()
	})

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

describe('the store, on bench v2', () => {
	it('works out back-links as collections load, and lists a place’s earthquakes once they have', async () => {
		serve(v2())
		const store = new Store()
		await store.load()
		expect(store.problems).toEqual([])
		const places = store.sources.places
		expect(places.values('Q90')).toMatchObject({ peopleBorn: ['person:Q34013'] })
		expect(store.sources.people.values('Q34013')).toMatchObject({ artworks: ['artwork:27992'] })
		expect(words(places.body('Q800'))[0]).toMatch(/^This place has .* earthquakes\. .*open the Earthquakes section/)
		const loading = store.need(page('quake-places'))
		flushSync()
		expect(words(places.body('Q800'))[0]).toMatch(/^Loading this place’s .* earthquakes…/)
		await loading
		flushSync()
		expect(places.values('Q800').earthquakes).toEqual(['earthquake:eq1', 'earthquake:eq3'])
		expect(store.pages['quake-places'].values('Q800').earthquakes).toEqual(['earthquake:eq1', 'earthquake:eq3'])
		expect(words(places.body('Q800'))).toEqual([])
	})

	it('shows the open page’s rows before it fetches what they don’t link to, and ends up the same for every page', async () => {
		serve(v2())
		const whole = new Store()
		await whole.load()
		const seen = (s: Store) => ({
			problems: s.problems,
			names: Object.fromEntries(PAGES.map((p) => p.collection).map((k) => [k, [...(s.names.get(byKey.get(k)!.kind) ?? [])]])),
			pages: Object.fromEntries(Object.entries(s.pages).map(([slug, src]) => [slug, { fields: src.fields, rows: src.data }])),
			sources: Object.fromEntries(Object.entries(s.sources).map(([key, src]) => [key, { fields: src.fields, rows: src.data }])),
			finds: s.finds().map(({ run, ...item }) => item).sort((a, b) => (a.id < b.id ? -1 : 1)),
		})
		const all = seen(whole)
		for (const p of PAGES.filter((p) => p.collection !== 'earthquakes')) {
			const asked = serve(v2())
			const store = new Store()
			let first: { fields: unknown; rows: unknown; asked: number; shown: string[] } | null = null
			const load = store.load(() => p)
			await vi.waitFor(() => {
				if (!store.pages[p.slug]) throw new Error('not yet')
				first ??= { fields: store.pages[p.slug].fields, rows: structuredClone(store.pages[p.slug].data), asked: asked.length, shown: Object.keys(store.sources) }
			}, { interval: 0 })
			await load
			// Complete at once: nothing about the page's rows changes as the rest comes in.
			expect(first!.fields, p.slug).toEqual(all.pages[p.slug].fields)
			expect(first!.rows, p.slug).toEqual(all.pages[p.slug].rows)
			expect(seen(store), p.slug).toEqual(all)
			if (p.section === 'YouTube') expect(first!.asked, p.slug).toBeLessThan(asked.length)
			if (first!.asked < asked.length) expect(first!.shown, p.slug).toEqual([p.collection])
		}
	})

	it('forgets a link pressed while the rest is loading once another page is opened, back on this one too', async () => {
		serve(v2())
		location.hash = '#/books'
		await new Promise((done) => setTimeout(done))
		const store = new Store()
		const load = store.load(() => page('books'))
		await vi.waitFor(() => expect(store.pages.books).toBeDefined(), { interval: 0 })
		store.section = 'Books'
		expect(store.ready).toBe(false)
		store.open('person:Q36322')
		for (const hash of ['#/films', '#/books']) {
			location.hash = hash
			dispatchEvent(new HashChangeEvent('hashchange'))
		}
		await load
		expect(location.hash).toBe('#/books')
		location.hash = ''
	})

	it('opens a link pressed while the rest is loading once it knows the page', async () => {
		serve(v2())
		location.hash = '#/books'
		const store = new Store()
		const load = store.load(() => page('books'))
		await vi.waitFor(() => expect(store.pages.books).toBeDefined(), { interval: 0 })
		store.section = 'Books'
		expect(store.ready).toBe(false)
		store.open('person:Q36322')
		expect(location.hash).toBe('#/books')
		await load
		expect(location.hash).toContain('#/authors')
		location.hash = ''
	})

	it('shows only the part of a shared collection a page is about', async () => {
		serve(v2())
		const store = new Store()
		await store.load()
		await store.need(page('quake-places'))
		const names = (slug: string) => store.pages[slug].data.map((r) => r.values.name)
		expect(names('artists')).toEqual(['Georges Seurat', 'Vincent van Gogh', 'Edward Hopper'])
		expect(names('authors')).toEqual(['Jane Austen', 'Herman Melville'])
		expect(names('film-people')).toEqual(['Larry Fine'])
		expect(names('youtube')).toEqual(['Me at the zoo', 'A second video'])
		expect(names('films')).toEqual(['Disorder in the Court'])
		expect(names('styles')).toEqual(['Pointillism', 'Post-Impressionism'])
		expect(names('book-subjects')).toEqual(['people', 'Courtship -- Fiction', 'Whaling -- Fiction'])
		expect(names('quake-places')).toEqual(['Costa Rica'])
	})

	it('fetches a page’s text when the page or its hover card opens', async () => {
		const asked = serve(v2())
		const store = new Store()
		await store.load()
		expect(asked.some((f) => f.includes('/text/'))).toBe(false)
		expect(store.peek('artwork:27992')?.text).toBeUndefined()
		await until(() => expect(store.peek('artwork:27992')?.text).toBe('Seurat’s best-known work.'))
		const books = store.sources.books
		expect(words(books.body('1342'))).toContain('Loading this page’s text…')
		await until(() => expect(words(books.body('1342'))).toContain('A novel of manners.'))
		expect(asked.filter((f) => f.includes('/text/'))).toEqual(['artworks/text/000.json', 'books/text/000.json'])
	})

	it('gives a preview a book’s summary, never its full text: only opening the page fetches the .txt', async () => {
		const files = v2()
		files.set('books/1342.txt', 'It is a truth universally acknowledged.')
		const asked = serve(files)
		const store = new Store()
		await store.load()
		const books = store.sources.books
		Object.assign(books.values('1342'), { text: { src: `${DATA}/books/1342.txt` } })
		const txt = () => asked.filter((f) => f.endsWith('.txt'))
		expect(words(books.previewBody('1342'))).toContain('Loading this page’s text…')
		await until(() => expect(words(books.previewBody('1342'))).toContain('A novel of manners.'))
		expect(words(books.previewBody('1342'))).not.toContain('Loading the full text…')
		await new Promise((r) => setTimeout(r, 10))
		expect(txt()).toEqual([])
		books.body('1342')
		await until(() => expect(words(books.body('1342'))).toContain('It is a truth universally acknowledged.'))
		expect(txt()).toEqual(['books/1342.txt'])
	})

	it('fetches a page’s text again when the page opens after it failed', async () => {
		const files = v2()
		const failing = new Set(['artworks/text/000.json'])
		const asked = serve(files, failing)
		const store = new Store()
		await store.load()
		const artworks = store.sources.artworks
		artworks.body('27992')
		await until(() => expect(words(artworks.body('27992'))).toEqual(['Couldn’t load this page’s text (500). Open the page again to try again.']))
		failing.clear()
		vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60_000)
		artworks.body('27992')
		await until(() => expect(words(artworks.body('27992'))).toContain('Seurat’s best-known work.'))
		expect(asked.filter((f) => f === 'artworks/text/000.json')).toHaveLength(2)
	})

	it('says when earthquakes couldn’t be loaded, and lists them once a retry loads them', async () => {
		const failing = new Set(['earthquakes/part-001.json'])
		serve(v2(), failing)
		const store = new Store()
		await store.load()
		await store.need(page('quake-places'))
		flushSync()
		expect(Object.keys(store.unavailable)).toEqual(['earthquakes'])
		const places = store.sources.places
		expect(words(places.body('Q800'))[0]).toMatch(/couldn’t be loaded\. Choose Try again/)
		failing.clear()
		await store.retry()
		flushSync()
		expect(store.unavailable).toEqual({})
		expect(places.values('Q800').earthquakes).toEqual(['earthquake:eq1', 'earthquake:eq3'])
		expect(words(places.body('Q800'))).toEqual([])
	})

	it('says which links a page can’t list when the collection they come from failed', async () => {
		const failing = new Set(['artworks/part-000.json'])
		serve(v2(), failing)
		const store = new Store()
		await store.load()
		flushSync()
		const people = store.sources.people
		expect(words(people.body('Q34013'))).toEqual(['Couldn’t load artworks, so this page doesn’t list its links from them. Choose Try again in the bar above to load them.'])
		failing.clear()
		await store.retry()
		flushSync()
		expect(people.values('Q34013').artworks).toEqual(['artwork:27992'])
		expect(words(people.body('Q34013'))).toEqual([])
	})
})

describe('the store, on bench v1', () => {
	it('reads the text a hover card and a page show from the rows', async () => {
		serve(await v1())
		const store = new Store()
		await store.load()
		expect(store.problems).toEqual([])
		expect(store.peek('artwork:27992')?.text).toBe('Seurat’s best-known work.')
		expect(store.peek('book:1342')?.text).toBe('A novel of manners.')
		expect(store.peek('video:jNQXAC9IVRw')?.text).toBe('The first video on YouTube.')
		expect(words(store.sources.artworks.body('27992'))).toEqual(['Seurat’s best-known work.', 'Exhibition history', 'Paris, Eighth Impressionist Exhibition, 1886.', 'New York, Seurat, 1958.'])
		expect(store.sources.people.values('Q34013')).toMatchObject({ artworks: ['artwork:27992'] })
	})
})

