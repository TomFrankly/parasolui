// Checks the deployed site with real requests, as a browser makes them: the app's page revalidates,
// its hashed files are cached for good, JS and JSON come brotli-compressed, the root pages are
// there, and the data host answers the app's origin with CORS and the same caching rules.
//
//   node apps/bench/deploy/check.mjs [--app-only]
//
// Prints each response's headers that matter, and exits 1 if any rule isn't met.
import { pathToFileURL } from 'node:url'
import { IMMUTABLE, REVALIDATE, appUrl, dataUrl, origin, readSite } from './site.mjs'

const SHOWN = ['cache-control', 'content-encoding', 'content-type', 'access-control-allow-origin', 'location', 'cf-cache-status']

/** A browser's GET: brotli or gzip, from the app's page. */
async function get(url, { from } = {}) {
	const headers = { 'accept-encoding': 'br, gzip', ...(from ? { origin: from } : {}) }
	try {
		const res = await fetch(url, { headers, redirect: 'manual' })
		const body = res.status === 200 ? await res.text() : ''
		return { url, status: res.status, headers: res.headers, body }
	} catch (e) {
		// Unreachable: no status, no headers, and every rule on it fails.
		return { url: `${url} (${e.cause?.code ?? e.message})`, status: 0, headers: new Headers(), body: '' }
	}
}

export async function check(site = readSite(), { appOnly = false, log = console.log } = {}) {
	const failures = []
	const expectOf = (res, what, ok) => {
		if (!ok) failures.push(`${res.url}: ${what}`)
	}
	const show = (res) => log(`${res.status} ${res.url}\n${SHOWN.filter((h) => res.headers.has(h)).map((h) => `  ${h}: ${res.headers.get(h)}`).join('\n')}`)

	const page = await get(appUrl(site))
	show(page)
	expectOf(page, 'the app’s page answers 200', page.status === 200)
	expectOf(page, `the app’s page revalidates (${REVALIDATE})`, page.headers.get('cache-control') === REVALIDATE)
	expectOf(page, 'the app’s page is brotli-compressed', page.headers.get('content-encoding') === 'br')
	const script = /src="([^"]+\.js)"/.exec(page.body)?.[1]
	expectOf(page, 'the app’s page loads a script', !!script)
	if (script) {
		const js = await get(new URL(script, appUrl(site)).href)
		show(js)
		expectOf(js, `a hashed file is cached for good (${IMMUTABLE})`, js.headers.get('cache-control') === IMMUTABLE)
		expectOf(js, 'JS is brotli-compressed', js.headers.get('content-encoding') === 'br')
	}
	if (site.base !== '/') {
		const root = await get(`${origin(site)}/`)
		show(root)
		expectOf(root, 'the root page answers 200 and links to the app', root.status === 200 && root.body.includes(`href="${site.base}"`))
		const bare = await get(`${origin(site)}${site.base.slice(0, -1)}`)
		show(bare)
		expectOf(bare, `the app’s address without its / is sent to ${site.base}`, bare.status >= 300 && bare.status < 400 && bare.headers.get('location') === site.base)
	}

	if (!appOnly) {
		const data = dataUrl(site)
		const manifest = await get(`${data}/manifest.json`, { from: origin(site) })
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
			const file = await get(`${data}/${part}`, { from: origin(site) })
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
