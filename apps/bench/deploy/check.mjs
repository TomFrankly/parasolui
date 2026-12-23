// Checks the deployed site with real requests, as a browser makes them: the app's page revalidates,
// every script and stylesheet the app's page and the root page can load is there, brotli-compressed
// and cached for good, a file that isn't there is never cached, and the data host answers the app's
// origin with CORS and the same caching rules.
//
//   node apps/bench/deploy/check.mjs [--app-only]
//
// A deploy takes a while to reach every Cloudflare location, so what fails is asked for again for up
// to a minute. Prints the headers that matter, and exits 1, naming the files, if any rule isn't met.
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { IMMUTABLE, REVALIDATE, appUrl, dataUrl, hashedFolders, origin, readSite } from './site.mjs'
import { pool } from './upload-data.mjs'

const SHOWN = ['cache-control', 'content-encoding', 'content-type', 'access-control-allow-origin', 'location', 'cf-cache-status']
/** Requests at a time, about what a browser makes to one host. */
const AT_ONCE = 12
/** How long one request may take, and how long after the last retry starts the check may still run, in ms. */
const REQUEST_MS = 15_000
/** Cloudflare sends a very small answer (under about 50 bytes) as it is; from this size on, it must be compressed. */
const COMPRESSED_FROM = 256
const FILE_TYPES = { js: /^(text|application)\/javascript\b/, css: /^text\/css\b/ }

/** A browser's GET: brotli or gzip, from the app's page. `request` is `fetch`; `until` ends it at that time at the latest. */
async function get(url, { from, request = fetch, until = Infinity } = {}) {
	const headers = { 'accept-encoding': 'br, gzip', ...(from ? { origin: from } : {}) }
	try {
		const signal = AbortSignal.timeout(Math.max(1, Math.min(REQUEST_MS, until - Date.now())))
		const res = await request(url, { headers, redirect: 'manual', signal })
		const body = await res.text()
		return { url, status: res.status, headers: res.headers, body: res.status === 200 ? body : '' }
	} catch (e) {
		// Unreachable: no status, no headers, and every rule on it fails.
		return { url: `${url} (${e.cause?.code ?? e.message})`, status: 0, headers: new Headers(), body: '' }
	}
}

/**
 * The addresses of the hashed scripts and stylesheets a page, script or stylesheet names: its tags,
 * imports, the lists of chunks it loads later, and `url()`s. A chunk's list names files from the
 * app's folder (`assets/x.js`) under a base path, and from its own (`./x.js`) without one.
 */
export function filesNamedIn(text, url, folder, site) {
	const found = new Set()
	for (const [, name] of text.matchAll(/["'`(]([^"'`()\s\\]*-[\w-]{8}\.(?:js|css))["'`)]/g)) {
		const file = URL.parse(name, name.startsWith('assets/') ? folder : url)
		if (file?.origin === origin(site) && hashedFolders(site).some((dir) => file.pathname.startsWith(dir))) found.add(file.origin + file.pathname)
	}
	return found
}

/** What's wrong with a script's or stylesheet's answer, in one line; null when nothing is. */
function fileProblem(res) {
	if (res.status !== 200) return res.status ? `answers ${res.status}, not 200` : 'doesn’t answer'
	const wrong = []
	const header = (name) => res.headers.get(name)
	if (!FILE_TYPES[res.url.slice(res.url.lastIndexOf('.') + 1)].test(header('content-type') ?? '')) wrong.push(`its type is ${header('content-type')}`)
	if (header('cache-control') !== IMMUTABLE) wrong.push(`it isn’t cached for good (${IMMUTABLE}): ${header('cache-control')}`)
	if (Buffer.byteLength(res.body) >= COMPRESSED_FROM && header('content-encoding') !== 'br') wrong.push('it isn’t brotli-compressed')
	return wrong.join('; ') || null
}

/**
 * One pass over the site's own host. `good` holds the files that passed, by address, with the files
 * each names: a later pass reads the pages again, so it follows a page that changed meanwhile, and
 * asks only for files that haven't passed.
 */
async function checkApp(site, good, options) {
	const failures = []
	const expectOf = (res, what, ok) => {
		if (!ok) failures.push(`${res.url}: ${what}`)
	}
	const shown = []
	const read = async (url) => {
		const res = await get(url, options)
		shown.push(res)
		return res
	}

	const page = await read(appUrl(site))
	expectOf(page, 'the app’s page answers 200', page.status === 200)
	expectOf(page, `the app’s page revalidates (${REVALIDATE})`, page.headers.get('cache-control') === REVALIDATE)
	expectOf(page, 'the app’s page is brotli-compressed', page.headers.get('content-encoding') === 'br')
	const pages = [{ page, folder: appUrl(site) }]
	if (site.base !== '/') {
		const root = await read(`${origin(site)}/`)
		expectOf(root, 'the root page answers 200 and links to the app', root.status === 200 && root.body.includes(`href="${site.base}"`))
		pages.push({ page: root, folder: `${origin(site)}/` })
		const bare = await read(`${origin(site)}${site.base.slice(0, -1)}`)
		expectOf(bare, `the app’s address without its / is sent to ${site.base}`, bare.status >= 300 && bare.status < 400 && bare.headers.get('location') === site.base)
	}

	const seen = new Set()
	for (const { page, folder } of pages) {
		let next = [...filesNamedIn(page.body, page.url, folder, site)]
		if (page.status === 200) expectOf(page, 'the page loads a script', next.some((url) => url.endsWith('.js')))
		while ((next = next.filter((url) => !seen.has(url))).length) {
			for (const url of next) seen.add(url)
			await pool(next.filter((url) => !good.has(url)), AT_ONCE, async (url) => {
				const res = await get(url, options)
				const problem = fileProblem(res)
				if (problem) failures.push(`${res.url}: ${problem}`)
				else good.set(url, filesNamedIn(res.body, url, folder, site))
			})
			next = [...new Set(next.flatMap((url) => [...(good.get(url) ?? [])]))]
		}
	}

	// A new made-up name each time, so no real file's address is ever asked for before it's there.
	for (const dir of hashedFolders(site)) {
		const missing = await read(`${origin(site)}${dir}missing-${randomUUID().slice(0, 8)}.js`)
		expectOf(missing, 'a file that isn’t there answers 404', missing.status === 404)
		expectOf(missing, 'a file that isn’t there is never cached (no-store)', missing.headers.get('cache-control') === 'no-store')
	}
	return { failures, shown, files: seen.size }
}

/**
 * Every rule the site breaks, one line each. What fails on the site's own host is tried again every
 * `every` ms for `wait` ms. `request` stands in for `fetch` in tests.
 */
export async function check(site = readSite(), { appOnly = false, log = console.log, wait = 60_000, every = 3_000, request = fetch } = {}) {
	const show = (res) => log(`${res.status} ${res.url}\n${SHOWN.filter((h) => res.headers.has(h)).map((h) => `  ${h}: ${res.headers.get(h)}`).join('\n')}`)
	const stopTrying = Date.now() + wait
	const good = new Map()
	let app = null
	for (;;) {
		app = await checkApp(site, good, { request, until: stopTrying + REQUEST_MS })
		if (!app.failures.length || Date.now() + every > stopTrying) break
		log(`${app.failures.length} not right yet, trying again: ${app.failures[0]}`)
		await new Promise((done) => setTimeout(done, every))
	}
	app.shown.forEach(show)
	log(`${app.files} scripts and stylesheets, ${good.size} of them loaded as they should`)
	const { failures } = app
	const expectOf = (res, what, ok) => {
		if (!ok) failures.push(`${res.url}: ${what}`)
	}

	if (!appOnly) {
		const data = dataUrl(site)
		const manifest = await get(`${data}/manifest.json`, { from: origin(site), request })
		show(manifest)
		expectOf(manifest, 'the manifest answers 200', manifest.status === 200)
		expectOf(manifest, `the manifest revalidates (${REVALIDATE})`, manifest.headers.get('cache-control') === REVALIDATE)
		expectOf(manifest, `the app’s origin may read it (CORS)`, manifest.headers.get('access-control-allow-origin') === origin(site))
		expectOf(manifest, 'JSON is brotli-compressed', manifest.headers.get('content-encoding') === 'br')
		let part = null
		try {
			part = JSON.parse(manifest.body).entries.find((e) => e.path.endsWith('.json') && e.path !== 'index.json')?.path
		} catch {
			// Reported above: the manifest didn't load.
		}
		if (part) {
			const file = await get(`${data}/${part}`, { from: origin(site), request })
			show(file)
			expectOf(file, `a dataset file is cached for good (${IMMUTABLE})`, file.headers.get('cache-control') === IMMUTABLE)
			expectOf(file, `the app’s origin may read it (CORS)`, file.headers.get('access-control-allow-origin') === origin(site))
			expectOf(file, 'JSON is brotli-compressed', file.headers.get('content-encoding') === 'br')
		}
	}
	return failures
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
	const failures = await check(readSite(), { appOnly: process.argv.includes('--app-only') })
	if (failures.length) {
		console.error(`\n${failures.length} not as they should be:\n  ${failures.join('\n  ')}`)
		process.exit(1)
	}
	console.log('\nEvery check passed.')
}
