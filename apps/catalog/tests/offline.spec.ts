/**
 * `parasol({ offline: true })` in a browser, against built apps (offline-app): the app loads with no network once it has
 * been opened, a new build waits for Reload, and turning the setting off lets everyone go. The specs that build an app
 * serve it with perf/first-load's `serve`; this one needs a server whose build changes under an open page, that can go
 * down, and that has an API and Range answers, so it has its own.
 */
import { expect, test, type Page } from '@playwright/test'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import { parasol } from '@parasolui/ui/vite'
import { REPO } from './perf/first-load'

const APP = join(REPO, 'apps/catalog/tests/offline-app')
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.wav': 'audio/wav' }
const PUBLIC = { 'words.txt': 'saved', 'big/en.txt': 'words 1', 'share/card.txt': 'card', 'a b/ü.txt': 'odd name', _headers: '/*', '.DS_Store': 'x', '404.html': 'gone' }

let work = ''
let count = 0
type Setting = Parameters<typeof parasol>[0]['offline']
const SETTING = { skip: ['share/**'], saveOnUse: ['big/**'] }

/** Builds the app as `name`, and returns its folder. */
async function buildAs(name: string, offline: Setting, { base = '/', files = {} as Record<string, string> } = {}) {
	const { build } = await import('vite')
	const at = join(work, String(count++))
	for (const [path, text] of Object.entries({ ...PUBLIC, ...files })) {
		mkdirSync(dirname(join(at, 'public', path)), { recursive: true })
		writeFileSync(join(at, 'public', path), text)
	}
	const setting = offline === undefined ? {} : { offline }
	await build({
		configFile: false,
		root: APP,
		base,
		publicDir: join(at, 'public'),
		logLevel: 'error',
		define: { __BUILD__: JSON.stringify(name) },
		plugins: [svelte({ configFile: false }), parasol({ icons: false, ...setting })],
		build: { outDir: join(at, 'dist'), emptyOutDir: true, sourcemap: true },
	})
	return join(at, 'dist')
}

/** A host for one build at a time, under `base`. */
async function host(dir: string, base = '/') {
	const site = { dir, down: false, missing: null as string | null, pageForMissing: false, asked: [] as string[], url: '', close: async () => {} }
	const answer = (req: IncomingMessage, res: ServerResponse) => {
		if (site.down) return void req.socket.destroy()
		const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
		site.asked.push(path)
		if (path.startsWith(`${base}api/`)) return void res.setHeader('Content-Type', 'text/html').end(`API ${req.method} ${req.headers.range ?? ''}`)
		if (!path.startsWith(base)) return void res.writeHead(200, { 'Content-Type': 'text/html' }).end('Another app')
		let file = join(site.dir, path.slice(base.length) || 'index.html')
		const there = existsSync(file) && statSync(file).isFile() && path.slice(base.length) !== site.missing
		if (!there && !site.pageForMissing) return void res.writeHead(404).end('Not found')
		if (!there) file = join(site.dir, 'index.html')
		// As a host that caches too much: a new build is still fetched, past the browser's cache.
		res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'max-age=86400' }).end(readFileSync(file))
	}
	const server = createServer(answer)
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
	site.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${base}`
	site.close = () => {
		server.closeAllConnections()
		return new Promise((done) => server.close(() => done()))
	}
	return site
}

const heading = (page: Page, build: string) => expect(page.getByRole('heading', { level: 1 })).toHaveText(`Build ${build}`)
const toast = (page: Page) => page.getByText('A new version is ready', { exact: true })
const reload = (page: Page) => page.getByRole('button', { name: 'Reload' }).click()
const caches = (page: Page) => page.evaluate(() => window.caches.keys())
/** The versions saved, without the cache of files saved on first use. */
const versions = (page: Page) => caches(page).then((all) => all.filter((n) => !n.endsWith(':used')))
const registrations = (page: Page) => page.evaluate(() => navigator.serviceWorker.getRegistrations().then((all) => all.length))
/** Waits until the first copy is saved and in charge of the page. */
const saved = (page: Page) => expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
/** Looks for a new version now, and waits until it's in or there is none. */
const look = (page: Page) => page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => reg!.update().then(() => {}, () => {})))
const text = (page: Page, path: string, init?: RequestInit) => page.evaluate(([p, i]) => fetch(p as string, i as RequestInit).then(async (r) => `${r.status} ${await r.text()}`, () => 'failed'), [path, init] as const)

test.describe('parasol({ offline })', () => {
	test.describe.configure({ timeout: 60_000 })
	const builds = {} as Record<'one' | 'same' | 'two' | 'publicOnly' | 'none' | 'off' | 'sub' | 'relative', string>
	let site: Awaited<ReturnType<typeof host>>

	test.beforeAll(async () => {
		test.setTimeout(3 * 60_000)
		work = mkdtempSync(join(tmpdir(), 'parasol-offline-'))
		builds.one = await buildAs('one', SETTING)
		builds.same = await buildAs('one', SETTING)
		builds.two = await buildAs('two', SETTING)
		builds.publicOnly = await buildAs('one', SETTING, { files: { 'words.txt': 'SAVED' } })
		builds.none = await buildAs('none', undefined)
		builds.off = await buildAs('off', false)
		builds.sub = await buildAs('sub', true, { base: '/notes/' })
		builds.relative = await buildAs('relative', true, { base: './' })
	})
	test.afterAll(() => rmSync(work, { recursive: true, force: true }))
	test.afterEach(() => site?.close())

	/** Opens the app and waits for its copy. */
	async function opened(page: Page, dir: string, base = '/') {
		site = await host(dir, base)
		await page.goto(site.url)
		await saved(page)
	}

	test('opened once, it loads with no network, and so does a screen it hadn’t opened', async ({ page }) => {
		await opened(page, builds.one)
		site.down = true
		await page.reload()
		await heading(page, 'one')
		await page.getByRole('button', { name: 'Open screen' }).click()
		await expect(page.getByTestId('late')).toHaveText('Screen of build one')
		// A route of the app's, and one with a dot in it.
		await page.goto(`${site.url}books/12`)
		await expect(page).toHaveTitle('Offline')
		await page.goto(`${site.url}books/v1.2`)
		await expect(page).toHaveTitle('Offline')
		expect(await text(page, '/words.txt')).toBe('200 saved')
		expect(await text(page, '/a%20b/%C3%BC.txt')).toBe('200 odd name')
	})

	test('the icon picker’s emoji work with no network, and ask no other site for anything', async ({ page }) => {
		const asked: string[] = []
		page.on('request', (r) => void (r.url().startsWith(site.url) || /^(data|blob):/.test(r.url()) || asked.push(r.url())))
		await opened(page, builds.one)
		site.down = true
		await page.reload()
		await page.getByRole('button', { name: 'Choose emoji' }).click()
		const search = page.getByRole('combobox', { name: 'Search Emoji' })
		await expect(page.getByRole('option', { name: 'Grinning face', exact: true })).toBeVisible()
		await search.fill('launch')
		await page.getByRole('option', { name: 'Rocket', exact: true }).click()
		await expect(page.getByTestId('picked')).toHaveText('🚀')
		expect(asked).toEqual([])
	})

	test('it saves the build’s files and public/, not the host’s, skipped ones or source maps', async ({ page }) => {
		await opened(page, builds.one)
		const paths = await page.evaluate(async () => {
			const names = await caches.keys()
			return (await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => decodeURIComponent(new URL(r.url).pathname))))).flat().sort()
		})
		expect(paths.filter((p) => !p.startsWith('/assets/'))).toEqual(['/', '/a b/ü.txt', '/words.txt'])
		expect(paths.filter((p) => p.endsWith('.js')).length).toBeGreaterThan(1)
		expect(paths.filter((p) => p.endsWith('.map'))).toEqual([])
	})

	test('a file saved on first use is fetched once, and again only when a build changes it', async ({ page }) => {
		await opened(page, builds.one)
		expect(site.asked).not.toContain('/big/en.txt')
		expect(await text(page, '/big/en.txt')).toBe('200 words 1')
		expect(await text(page, '/big/en.txt')).toBe('200 words 1')
		expect(site.asked.filter((p) => p === '/big/en.txt')).toHaveLength(1)
		// The next build has the same file: its copy stays, and works offline.
		site.dir = builds.two
		await look(page)
		await reload(page)
		await heading(page, 'two')
		site.down = true
		expect(await text(page, '/big/en.txt')).toBe('200 words 1')
	})

	test('an API, another origin, a missing file and part of a file answer as they would without it', async ({ page }) => {
		await opened(page, builds.one)
		expect(await text(page, '/api/items')).toBe('200 API GET ')
		expect(await text(page, '/api/items', { method: 'POST' })).toBe('200 API POST ')
		expect(await text(page, '/api/video', { headers: { Range: 'bytes=0-9' } })).toBe('200 API GET bytes=0-9')
		expect(await text(page, '/assets/gone.js')).toBe('404 Not found')
		expect(await text(page, '/share/card.txt')).toBe('200 card')
		// Part of a saved file, as audio and video ask for.
		expect(await text(page, '/words.txt', { headers: { Range: 'bytes=1-2' } })).toBe('206 av')
		expect(await text(page, '/words.txt', { headers: { Range: 'bytes=-2' } })).toBe('206 ed')
		expect(await text(page, '/words.txt', { headers: { Range: 'bytes=99-' } })).toMatch(/^416/)
		const other = await host(builds.two)
		expect(await page.evaluate((url) => fetch(url, { mode: 'no-cors' }).then((r) => r.type), `${other.url}words.txt`)).toBe('opaque')
		await other.close()
		// An address of the server's, opened as a page.
		await page.goto(`${site.url}api/report`)
		await expect(page.locator('body')).toHaveText('API GET')
	})

	test('a new build waits for Reload, which saves first; the same build says nothing', async ({ page }) => {
		await opened(page, builds.one)
		site.dir = builds.same
		await look(page)
		await page.waitForTimeout(300)
		await expect(toast(page)).toHaveCount(0)

		site.dir = builds.two
		await look(page)
		await expect(toast(page)).toBeVisible()
		// Loading it again without Reload keeps the version the person has.
		await page.reload()
		await heading(page, 'one')
		await expect(toast(page)).toBeVisible()

		const draft = page.getByLabel('Draft')
		await draft.fill('fail')
		await reload(page)
		await expect(page.getByText('Couldn’t save your changes', { exact: true })).toBeVisible()
		await heading(page, 'one')
		await expect(draft).toHaveValue('fail')
		await draft.fill('kept')
		await page.getByRole('button', { name: 'Retry' }).click()
		await heading(page, 'two')
		await expect(draft).toHaveValue('kept')
		await expect.poll(() => versions(page)).toHaveLength(1)
		site.down = true
		await page.reload()
		await heading(page, 'two')
	})

	test('a change to one public file is a new version, saved past the browser’s own cache', async ({ page }) => {
		await opened(page, builds.one)
		site.dir = builds.publicOnly
		await look(page)
		await reload(page)
		await expect(toast(page)).toHaveCount(0)
		await saved(page)
		expect(await text(page, '/words.txt')).toBe('200 SAVED')
	})

	test('one tab’s Reload leaves the other’s text and its later screens alone', async ({ page, context }) => {
		await opened(page, builds.one)
		const other = await context.newPage()
		await other.goto(`${site.url}?tab=b`)
		await heading(other, 'one')
		await other.getByLabel('Draft').fill('not saved yet')
		site.dir = builds.two
		await look(page)
		await reload(page)
		await heading(page, 'two')

		await expect(other.getByLabel('Draft')).toHaveValue('not saved yet')
		// Its chunk isn't on the server any more.
		await other.getByRole('button', { name: 'Open screen' }).click()
		await expect(other.getByTestId('late')).toHaveText('Screen of build one')
		await expect(toast(other)).toBeVisible()
		// Reloading the first again doesn't take the old files from the second.
		await page.reload()
		await heading(page, 'two')
		expect(await versions(page)).toHaveLength(2)
		await reload(other)
		await heading(other, 'two')
		await expect(other.getByLabel('Draft')).toHaveValue('not saved yet')
		// Nobody is on the old version now, so its files go.
		await expect.poll(async () => (await text(other, '/api/ping'), versions(other))).toHaveLength(1)
	})

	test('a build with a file missing isn’t used, whole or in part', async ({ page }) => {
		site = await host(builds.one)
		await page.goto(site.url)
		await saved(page)
		site.dir = builds.publicOnly
		for (const pageForMissing of [false, true]) {
			Object.assign(site, { missing: 'words.txt', pageForMissing })
			await look(page)
			await page.waitForTimeout(500)
			await expect(toast(page)).toHaveCount(0)
			expect(await versions(page)).toHaveLength(1)
		}
		site.down = true
		await page.reload()
		await heading(page, 'one')
		expect(await text(page, '/words.txt')).toBe('200 saved')
		// Once the host has it, the next look takes it.
		Object.assign(site, { down: false, missing: null })
		await look(page)
		await expect(toast(page)).toBeVisible()
	})

	test('without the setting there’s no worker', async ({ page }) => {
		expect(existsSync(join(builds.none, 'sw.js'))).toBe(false)
		site = await host(builds.none)
		await page.goto(site.url)
		await heading(page, 'none')
		await page.waitForTimeout(1500)
		expect(await registrations(page)).toBe(0)
		expect(site.asked).not.toContain('/sw.js')
	})

	test('`offline: false` later removes the worker and what it saved', async ({ page, context }) => {
		await opened(page, builds.one)
		const other = await context.newPage()
		await other.goto(`${site.url}?tab=b`)
		await heading(other, 'one')
		site.dir = builds.off
		await look(page)
		await reload(page)
		await heading(page, 'off')
		await other.getByRole('button', { name: 'Open screen' }).click()
		await expect(other.getByTestId('late')).toHaveText('Screen of build one')
		await reload(other)
		await heading(other, 'off')
		await expect.poll(() => caches(page)).toEqual([])
		await expect.poll(() => registrations(page)).toBe(0)
	})

	for (const [what, pageForMissing] of [['404s', false], ['its page', true]] as const) {
		test(`leaving the setting out later still lets people go, on a host that answers sw.js with ${what}`, async ({ page }) => {
			await opened(page, builds.one)
			Object.assign(site, { dir: builds.none, pageForMissing })
			// A look that finds no network changes nothing.
			const back = () => page.evaluate(() => {
				const now = Date.now
				Date.now = () => now() + 61_000
				window.dispatchEvent(new Event('focus'))
			})
			site.down = true
			await back()
			await page.waitForTimeout(500)
			expect(await registrations(page)).toBe(1)
			site.down = false
			await back()
			await expect(toast(page)).toBeVisible()
			await reload(page)
			await heading(page, 'none')
			expect(await registrations(page)).toBe(0)
		})
	}

	// The guide's "Replace a service worker you already have", with the function it gives, read from the page.
	for (const [how, name] of [['the same name', 'sw.js'], ['another name', 'old-worker.js']] as const) {
		test(`an app with a worker of its own (${how}) moves to the kit’s, and what was written stays`, async ({ page, context }) => {
			const clearOldCopy = /async function clearOldCopy\(\) \{[\s\S]*?\n {3}\}/.exec(readFileSync(join(REPO, 'docs/guides/offline.md'), 'utf8'))![0]
			const clear = (p: Page) => p.evaluate(`(${clearOldCopy})()`)
			const old = join(work, `old-${name}`)
			mkdirSync(old, { recursive: true })
			writeFileSync(join(old, 'index.html'), `<!doctype html><h1>Build old</h1><label>Draft <input oninput="localStorage.setItem('draft', this.value)"></label><script>navigator.serviceWorker.register('/${name}')</script>`)
			writeFileSync(join(old, name), `
				self.addEventListener('install', (e) => e.waitUntil(caches.open('my-app-1').then((c) => c.addAll(['/'])).then(() => self.skipWaiting())))
				self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
				self.addEventListener('fetch', (e) => e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request))))`)
			await opened(page, old)
			await page.getByLabel('Draft').fill('Written before')
			await page.evaluate(() => new Promise<void>((done) => {
				const open = indexedDB.open('notes', 1)
				open.onupgradeneeded = () => open.result.createObjectStore('notes').put('A note', 'one')
				open.onsuccess = () => (open.result.close(), done())
			}))

			site.dir = builds.one
			if (name !== 'sw.js') {
				site.dir = join(work, `new-${name}`)
				cpSync(builds.one, site.dir, { recursive: true })
				cpSync(join(builds.one, 'sw.js'), join(site.dir, name))
			}
			await look(page)
			await expect.poll(() => page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => !!reg?.waiting))).toBe(true)
			// While the old worker still answers, nothing of its is cleared.
			await clear(page)
			expect(await caches(page)).toContain('my-app-1')
			await page.reload()
			await heading(page, 'old')

			const next = await context.newPage()
			await page.close()
			// A visit at a time: a tab opened the moment the last one closed stays with the old worker, and under another name
			// the app's own sw.js takes one more visit. The guide's function clears the old files on the first it can.
			await expect(async () => {
				await next.goto('about:blank')
				await next.waitForTimeout(200)
				await next.goto(site.url)
				await expect(next.getByRole('heading', { level: 1 })).toHaveText('Build one', { timeout: 500 })
				await expect(next.getByLabel('Draft')).toHaveValue('Written before')
				await clear(next)
				expect(await caches(next)).not.toContain('my-app-1')
			}).toPass()
			expect(await next.evaluate(() => new Promise((done) => {
				const open = indexedDB.open('notes', 1)
				open.onsuccess = () => {
					const get = open.result.transaction('notes').objectStore('notes').get('one')
					get.onsuccess = () => done(get.result)
				}
			}))).toBe('A note')
			site.down = true
			await next.reload()
			await heading(next, 'one')
			await expect(next.getByLabel('Draft')).toHaveValue('Written before')
		})
	}

	for (const build of ['sub', 'relative'] as const) {
		test(`in a folder (${build}), it covers that folder and no other app’s`, async ({ page }) => {
			site = await host(builds[build], '/notes/')
			await page.goto(new URL('/', site.url).href)
			await page.evaluate(() => caches.open('parasol-offline:/:0123').then((c) => c.put('/x', new Response('theirs'))))
			await page.goto(site.url)
			await saved(page)
			expect(await page.evaluate(() => navigator.serviceWorker.ready.then((r) => new URL(r.scope).pathname))).toBe('/notes/')
			expect(await caches(page)).toContain('parasol-offline:/:0123')
			await page.goto(new URL('/elsewhere', site.url).href)
			await expect(page.locator('body')).toHaveText('Another app')
			site.down = true
			await page.goto(site.url)
			await heading(page, build)
			await page.getByRole('button', { name: 'Open screen' }).click()
			await expect(page.getByTestId('late')).toHaveText(`Screen of build ${build}`)
		})
	}
})
