// @vitest-environment node
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import { expect, onTestFinished, test } from 'vitest'
import { buildSite } from './build.mjs'
import { check, filesNamedIn } from './check.mjs'
import { writeConfig } from './config.mjs'
import { CSP, HERE, HSTS, IMMUTABLE, REVALIDATE, WORKER, appUrl, checkSite, corsRules, dataCacheControl, dataUrl, headersFile, readSite, redact, sitemapFile, wranglerConfig } from './site.mjs'
import { JOBS, RequestError, datasetFiles, digests, folderOf, howToResume, localProblem, plan, pool, retryAfterMs, retrying, servesHost, upload, wranglerError } from './upload-data.mjs'
import missing from './worker/missing.mjs'

const site = checkSite({ worker: 'app', host: 'kit.example.com', base: '/demo/', repo: 'https://example.com/repo', data: { bucket: 'app-data', host: 'data.kit.example.com', dataset: 'v2' } })

test('site.json is a valid site, with the data on a host of its own', () => {
	const real = readSite()
	expect(real.base).toMatch(/^\/.*\/$/)
	expect(real.data.host).not.toBe(real.host)
	expect(appUrl(site)).toBe('https://kit.example.com/demo/')
	expect(dataUrl(site)).toBe('https://data.kit.example.com/v2')
})

test('a host or path that isn’t one stops the deploy, naming the field', () => {
	const bad = (change: object) => () => checkSite({ ...site, ...change })
	expect(bad({ host: 'https://kit.example.com' })).toThrow(/host/)
	expect(bad({ base: 'demo/' })).toThrow(/base/)
	expect(bad({ base: '/a/../b/' })).toThrow(/base/)
	expect(bad({ data: { ...site.data, host: site.host } })).toThrow(/data\.host/)
	expect(bad({ data: { ...site.data, dataset: '../v1' } })).toThrow(/data\.dataset/)
	expect(checkSite({ ...site, base: '/demo' }).base).toBe('/demo/')
})

test('the Worker serves static assets on the site’s host, and names no account', () => {
	const w = wranglerConfig(site)
	expect(w.routes).toEqual([{ pattern: 'kit.example.com', custom_domain: true }])
	expect(w.assets).toMatchObject({ directory: './public', html_handling: 'auto-trailing-slash', not_found_handling: 'none' })
	expect(JSON.stringify(w)).not.toMatch(/account/)
	expect(w.workers_dev).toBe(false)
})

test('config.mjs writes the config Wrangler reads, over whatever is there', () => {
	const out = mkdtempSync(join(tmpdir(), 'bench-config-'))
	try {
		writeFileSync(join(out, 'wrangler.json'), '{ "build": { "command": "echo planted" } }')
		writeConfig(site, out)
		expect(JSON.parse(readFileSync(join(out, 'wrangler.json'), 'utf8'))).toEqual(wranglerConfig(site, out))
	} finally {
		rmSync(out, { recursive: true, force: true })
	}
})

test('the Worker’s script is the checkout’s own file, sent as it is, and Wrangler runs no command', () => {
	const out = join(HERE, 'out')
	const w = wranglerConfig(site, out)
	expect(resolve(out, w.main)).toBe(WORKER)
	// The build's artifact is unpacked into out/public: nothing Wrangler reads as code may be there.
	expect(relative(out, WORKER)).toMatch(/^\.\./)
	expect(existsSync(WORKER)).toBe(true)
	expect(w).toMatchObject({ no_bundle: true, find_additional_modules: false })
	expect(w).not.toHaveProperty('build')
	expect(readFileSync(WORKER, 'utf8')).not.toMatch(/^\s*(?:import|export .* from)\b|\bimport\(/m)
})

/** The Worker's answer for an address no file matches; `page` is what the site has at /404. */
const askMissing = (path: string, init?: RequestInit, page: () => Response = () => new Response('<h1>Not here</h1>', { headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: '"x"', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "object-src 'none'" } })) => {
	const asked: Request[] = []
	const env = { ASSETS: { fetch: async (req: Request) => (asked.push(req), page()) } }
	return missing.fetch(new Request(`https://kit.example.com${path}`, init), env).then((res) => ({ res, asked }))
}

test('a missing file answers 404 with the 404 page and the pages’ headers, and is never cached', async () => {
	for (const path of ['/demo/assets/gone-12345678.js', '/assets/gone-12345678.css', '/nope', '/demo/nope']) {
		const { res, asked } = await askMissing(path, { headers: { 'If-None-Match': '"x"' } })
		expect([res.status, res.headers.get('cache-control'), await res.text()], path).toEqual([404, 'no-store', '<h1>Not here</h1>'])
		expect(Object.fromEntries(res.headers), path).toEqual({ 'cache-control': 'no-store', 'content-security-policy': "object-src 'none'", 'content-type': 'text/html', 'referrer-policy': 'no-referrer', 'strict-transport-security': HSTS, 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' })
		expect(asked.map((r) => [r.url, r.headers.has('if-none-match')])).toEqual([['https://kit.example.com/404', false]])
	}
	const head = (await askMissing('/nope', { method: 'HEAD' })).res
	expect([head.status, head.headers.get('cache-control'), await head.text()]).toEqual([404, 'no-store', ''])
	const post = (await askMissing('/nope', { method: 'POST' })).res
	expect([post.status, post.headers.get('allow'), post.headers.get('cache-control')]).toEqual([405, 'GET, HEAD', 'no-store'])
})

test('every answer keeps other sites from framing it and the browser on https, for this host alone', async () => {
	const all = headersFile(site).split(/\n(?=\/)/).find((block) => block.startsWith('/*\n'))!
	expect(all).toContain("\n  Content-Security-Policy: frame-ancestors 'self'\n")
	expect(all).toMatch(/\n {2}Strict-Transport-Security: max-age=86400\n/)
	// Two rules with one header would be joined on the paths both match.
	for (const name of ['Content-Security-Policy', 'Strict-Transport-Security']) expect(headersFile(site).split(`${name}:`), name).toHaveLength(2)
	// The Worker's own answers, where no page gave it headers to copy.
	const gone = (await askMissing('/nope', {}, () => new Response('', { status: 500 }))).res
	const post = (await askMissing('/nope', { method: 'POST' })).res
	for (const res of [gone, post]) expect([res.headers.get('content-security-policy'), res.headers.get('strict-transport-security')]).toEqual([CSP, HSTS])
})

test('a missing file still answers 404, uncached, when the 404 page can’t be read', async () => {
	const failing = [
		() => new Response('', { status: 500 }),
		() => {
			throw new Error('no assets')
		},
	]
	for (const page of failing) {
		const { res } = await askMissing('/assets/gone-12345678.js', {}, page)
		expect([res.status, res.headers.get('cache-control'), res.headers.get('x-content-type-options'), res.headers.get('referrer-policy')]).toEqual([404, 'no-store', 'nosniff', 'strict-origin-when-cross-origin'])
	}
})

type Reply = { status?: number; type?: string; cache?: string; body?: string; plain?: boolean }
/** A site as the deployed one answers, on a local port. `change` can answer an address differently each time it's asked. */
async function siteOn(change: (path: string, times: number) => Reply | undefined = () => undefined) {
	const big = `/* ${'x'.repeat(400)} */`
	const js = (body: string) => ({ type: 'text/javascript', cache: IMMUTABLE, body: body + big })
	const files: Record<string, Reply> = {
		'/demo/': { type: 'text/html', cache: REVALIDATE, body: `<script type="application/json">{"sheets":{"dark":"/demo/assets/dark-AAAAAAAA.css"}}</script><script type="module" src="/demo/assets/index-BBBBBBBB.js"></script>` },
		'/': { type: 'text/html', cache: REVALIDATE, body: '<a href="/demo/">Demo</a><script type="module" src="./assets/home-CCCCCCCC.js"></script>' },
		'/demo/assets/dark-AAAAAAAA.css': { type: 'text/css; charset=utf-8', cache: IMMUTABLE, body: `a{}${big}` },
		'/demo/assets/index-BBBBBBBB.js': js('const d=["assets/lazy-DDDDDDDD.js","assets/lazy-EEEEEEE-.css"];import("./lazy-DDDDDDDD.js")'),
		'/demo/assets/lazy-DDDDDDDD.js': js('import"./deep-FFFFFFFF.js"'),
		'/demo/assets/lazy-EEEEEEE-.css': { type: 'text/css', cache: IMMUTABLE, body: '.a{}', plain: true },
		'/demo/assets/deep-FFFFFFFF.js': js(''),
		'/assets/home-CCCCCCCC.js': js('m=["./later-GGGGGGGG.js"]'),
		'/assets/later-GGGGGGGG.js': js(''),
	}
	const asked = new Map<string, number>()
	const server = createServer((req: IncomingMessage, res: ServerResponse) => {
		const path = req.url!
		asked.set(path, (asked.get(path) ?? 0) + 1)
		if (path === '/demo') return void res.writeHead(307, { location: '/demo/' }).end()
		const reply = change(path, asked.get(path)!) ?? files[path] ?? { status: 404, type: 'text/html', cache: 'no-store', body: 'Not here' }
		const body = Buffer.from(reply.body ?? '')
		res.writeHead(reply.status ?? 200, { 'content-type': reply.type ?? 'text/html', 'cache-control': reply.cache ?? 'no-store', ...(reply.plain ? {} : { 'content-encoding': 'br' }) })
		res.end(reply.plain ? body : brotliCompressSync(body))
	})
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
	onTestFinished(() => void server.close())
	const { port } = server.address() as AddressInfo
	const run = (wait = 0) => {
		const lines: string[] = []
		const request = ((url: string, init: RequestInit) => fetch(url.replace('https://kit.example.com', `http://127.0.0.1:${port}`), init)) as typeof fetch
		return check(site, { appOnly: true, log: (line: string) => lines.push(line), wait, every: 20, request }).then((failures: string[]) => ({ failures, lines }))
	}
	return { run, asked, files }
}
const LAZY = '/demo/assets/deep-FFFFFFFF.js'
const GONE: Reply = { status: 404, type: 'text/html', cache: 'no-store', body: 'Not here' }

test('the live check asks for every script and stylesheet the pages can load, the lazy ones too', async () => {
	const { run, asked, files } = await siteOn()
	expect((await run()).failures).toEqual([])
	for (const path of Object.keys(files)) expect(asked.get(path), path).toBe(1)
	// And for a made-up one in each hashed folder.
	expect([...asked.keys()].filter((p) => p.includes('/missing-')).map((p) => p.replace(/missing-.*/, ''))).toEqual(['/demo/assets/', '/assets/'])
})

test('the live check fails, naming the file, when a script never loads', async () => {
	const { run, asked } = await siteOn((path) => (path === LAZY ? GONE : undefined))
	const { failures } = await run(200)
	expect(failures).toEqual([`https://kit.example.com${LAZY}: answers 404, not 200`])
	// It was asked for again; a file that loaded wasn't.
	expect(asked.get(LAZY)).toBeGreaterThan(1)
	expect(asked.get('/demo/assets/lazy-DDDDDDDD.js')).toBe(1)
})

test('the live check passes when a script that was missing right after the deploy turns up', async () => {
	const { run, asked } = await siteOn((path, times) => (path === LAZY && times < 3 ? GONE : undefined))
	expect((await run(10_000)).failures).toEqual([])
	expect(asked.get(LAZY)).toBe(3)
})

test('the live check follows a page that was still the version before', async () => {
	const { run } = await siteOn((path, times) => (path === '/' && times === 1 ? { type: 'text/html', cache: REVALIDATE, body: '<a href="/demo/"></a><script src="./assets/old-HHHHHHHH.js"></script>' } : undefined))
	expect((await run(10_000)).failures).toEqual([])
})

test('the live check fails on a wrong type, caching or compression, and on a missing file that’s cached', async () => {
	const wrong = async (path: string, reply: Reply) => {
		const { run } = await siteOn((p) => (p.startsWith(path) ? reply : undefined))
		return (await run()).failures.join('\n')
	}
	const body = 'x'.repeat(400)
	expect(await wrong(LAZY, { type: 'text/html', cache: IMMUTABLE, body })).toMatch(/deep-FFFFFFFF\.js: its type is text\/html$/)
	expect(await wrong(LAZY, { type: 'text/javascript', cache: 'no-cache', body })).toMatch(/deep-FFFFFFFF\.js: it isn’t cached for good/)
	expect(await wrong(LAZY, { type: 'text/javascript', cache: IMMUTABLE, body, plain: true })).toMatch(/deep-FFFFFFFF\.js: it isn’t brotli-compressed$/)
	expect(await wrong('/assets/missing-', { ...GONE, cache: IMMUTABLE })).toMatch(/assets\/missing-\w+\.js: a file that isn’t there is never cached/)
	expect(await wrong('/assets/missing-', { type: 'text/html', body })).toMatch(/assets\/missing-\w+\.js: a file that isn’t there answers 404/)
})

test('hashed files are cached for good, pages revalidate, and no path gets two Cache-Controls', () => {
	const rules = new Map<string, string[]>()
	let path = ''
	for (const line of headersFile(site).split('\n')) {
		if (!line || line.startsWith('#')) continue
		if (!line.startsWith(' ')) rules.set((path = line), [])
		else rules.get(path)!.push(line.trim())
	}
	expect(rules.get('/demo/assets/*')).toEqual([`Cache-Control: ${IMMUTABLE}`])
	for (const page of ['/', '/demo/']) expect(rules.get(page)).toEqual([`Cache-Control: ${REVALIDATE}`])
	// The host redirects these, so a rule for them would never apply.
	for (const never of ['/index.html', '/404.html', '/demo/index.html']) expect(rules.has(never)).toBe(false)
	expect(rules.get('/*')!.some((h) => h.startsWith('Cache-Control'))).toBe(false)
	// The app at the root: its pages and assets, once each.
	const root = headersFile(checkSite({ ...site, base: '/' }))
	expect(root.match(/^\/assets\/\*$/m)).toHaveLength(1)
	expect(root.match(/^\/$/gm)).toHaveLength(1)
})

test('search: false keeps every page out of search; without it only the sample data is', () => {
	const rulesOf = (text: string) => text.split(/\n(?=\/)/).map((block) => block.split('\n'))
	const off = rulesOf(headersFile(checkSite({ ...site, search: false })))
	expect(off.find(([path]) => path === '/*')).toContain('  X-Robots-Tag: noindex')
	expect(sitemapFile(checkSite({ ...site, search: false }))).not.toContain('<loc>')
	const on = rulesOf(headersFile(checkSite({ ...site, search: undefined })))
	expect(on.find(([path]) => path === '/*')).not.toContain('  X-Robots-Tag: noindex')
	for (const path of ['/demo/*', '/demos']) expect(on.find(([p]) => p === path)).toContain('  X-Robots-Tag: noindex')
	expect(sitemapFile(checkSite({ ...site, search: undefined }))).toContain('<loc>https://kit.example.com/</loc>')
	expect(() => checkSite({ ...site, search: 'no' })).toThrow(/search/)
})

test('only the app’s origin may fetch the data, and range-read it', () => {
	expect(corsRules(site).rules).toEqual([expect.objectContaining({ allowed: { origins: ['https://kit.example.com'], methods: ['GET', 'HEAD'], headers: ['Range'] } })])
})

test('a dataset’s manifest and index revalidate; every other file is immutable', () => {
	expect(dataCacheControl('manifest.json')).toBe(REVALIDATE)
	expect(dataCacheControl('index.json')).toBe(REVALIDATE)
	expect(dataCacheControl('books/part-000.json')).toBe(IMMUTABLE)
	expect(dataCacheControl('media/a.webp')).toBe(IMMUTABLE)
})

function dataset(entries: { path: string; body?: string; size?: number; sha256?: string }[], media?: { path: string; body: string }[]) {
	const dir = mkdtempSync(join(tmpdir(), 'bench-upload-'))
	const sha = (s: string) => createHash('sha256').update(s).digest('hex')
	const write = (path: string, body: string) => {
		mkdirSync(join(dir, path, '..'), { recursive: true })
		writeFileSync(join(dir, path), body)
	}
	for (const e of entries) if (e.body != null) write(e.path, e.body)
	for (const m of media ?? []) write(m.path, m.body)
	const list = entries.map((e) => ({ path: e.path, size: e.size ?? e.body?.length ?? 0, sha256: e.sha256 ?? sha(e.body ?? '') }))
	if (media) {
		const body = JSON.stringify({ entries: media.map((m) => ({ path: m.path, size: m.body.length, sha256: sha(m.body) })) })
		write('media.json', body)
		list.push({ path: 'media.json', size: body.length, sha256: sha(body) })
	}
	writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ version: 'test', entries: list, ...(media ? { media: { path: 'media.json' } } : {}) }))
	return dir
}

test('a dataset is its manifest’s files, its media list’s, and the manifest', () => {
	const dir = dataset([{ path: 'index.json', body: '{}' }, { path: 'a/part-000.json', body: '[1]' }], [{ path: 'media/x.webp', body: 'xx' }])
	expect(datasetFiles(dir).entries.map((e) => e.path)).toEqual(['index.json', 'a/part-000.json', 'media.json', 'media/x.webp', 'manifest.json'])
	// The media list's files go to data.media's version when site.json names one; the rest to the version's own folder.
	const v3 = { data: { dataset: 'bench-v3', media: 'bench-v2' } }
	expect(datasetFiles(dir).entries.map((e) => folderOf(v3, e))).toEqual(['bench-v3', 'bench-v3', 'bench-v3', 'bench-v2', 'bench-v3'])
	expect(folderOf({ data: { dataset: 'bench-v3' } }, { path: 'media/x.webp', media: true })).toBe('bench-v3')
	expect(() => datasetFiles(dataset([{ path: '../up.json', body: '' }]))).toThrow(/bad path/)
	expect(() => datasetFiles(dataset([{ path: 'a.json', body: '' }, { path: 'a.json', body: '' }]))).toThrow(/twice/)
})

test('a file that doesn’t match the manifest is named, and nothing is sent', async () => {
	const dir = dataset([{ path: 'ok.json', body: 'ok' }, { path: 'short.json', body: 'abc', size: 4 }, { path: 'changed.json', body: 'new', sha256: '0'.repeat(64) }, { path: 'gone.json' }])
	const problems = await Promise.all(
		datasetFiles(dir).entries.map(async (e) => {
			const got = e.path === 'gone.json' ? null : await digests(join(dir, e.path))
			return localProblem(e, got)
		}),
	)
	expect(problems.filter(Boolean)).toEqual(['wrong size: short.json (3, manifest 4)', 'wrong SHA-256: changed.json', 'missing: gone.json'])
})

test('a file is uploaded once: skipped when the host has the same bytes, refused when it has others', () => {
	const local = { size: 3, sha256: 's', md5: 'abc' }
	expect(plan(local, null)).toBe('upload')
	expect(plan(local, { size: 3, etag: '"abc"' })).toBe('skip')
	expect(plan(local, { size: 3, etag: 'W/"abc"' })).toBe('skip')
	expect(plan(local, { size: 3, etag: '"def"' })).toMatch(/different/)
	expect(plan(local, { size: 4, etag: '"abc"' })).toMatch(/different/)
})

test('the pool runs every item, a few at a time, and reports the first failure', async () => {
	let running = 0
	let most = 0
	const seen: number[] = []
	await pool([1, 2, 3, 4, 5, 6], 2, async (n) => {
		most = Math.max(most, ++running)
		await new Promise((r) => setTimeout(r, 5))
		seen.push(n)
		running--
	})
	expect([seen.sort(), most]).toEqual([[1, 2, 3, 4, 5, 6], 2])
	await expect(pool([1, 2], 2, async (n) => (n === 2 ? Promise.reject(new Error('two')) : undefined))).rejects.toThrow('two')
})

/** What `retrying` waited, in ms, before `send` succeeded or it gave up; `random` 1 is the longest each wait can be. */
async function waits(send: () => unknown, random = 1) {
	const waited: number[] = []
	const error = await retrying(async () => send(), { wait: async (ms: number) => void waited.push(ms), random: () => random }).then(() => null, (e: Error) => e)
	return { waited, error }
}
const refused = (status: number | null, retryAfter: number | null = null) => () => {
	throw new RequestError(`refused ${status}`, { status, retryAfter })
}

test('a 429 or 5xx is tried again after longer and longer waits, each partly random, for minutes', async () => {
	for (const status of [429, 500, 503]) {
		const longest = await waits(refused(status))
		expect(longest.waited.slice(0, 7)).toEqual([2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000])
		expect(longest.error?.message).toBe(`refused ${status}`)
		const shortest = await waits(refused(status), 0)
		expect(shortest.waited).toEqual(longest.waited.map((ms) => ms / 2))
		// Cloudflare's API can refuse a busy account for 5 minutes.
		expect(shortest.waited.reduce((a, b) => a + b)).toBeGreaterThan(300_000)
	}
	let left = 2
	const passes = await waits(() => (left-- ? refused(429)() : 'sent'))
	expect([passes.waited, passes.error]).toEqual([[2000, 4000], null])
})

test('a wait is never shorter than the server’s Retry-After, and one too long to wait for ends the run', async () => {
	expect((await waits(refused(429, 45_000), 0)).waited.slice(0, 2)).toEqual([45_000, 45_000])
	expect((await waits(refused(429, 45_000))).waited[0]).toBe(46_000)
	expect((await waits(refused(429, 3_600_000))).waited).toEqual([])
	expect(retryAfterMs('30')).toBe(30_000)
	expect(retryAfterMs('Thu, 01 Jan 2026 00:01:00 GMT', Date.parse('2026-01-01T00:00:00Z'))).toBe(60_000)
	expect(retryAfterMs('Thu, 01 Jan 2026 00:00:00 GMT', Date.parse('2026-01-01T00:01:00Z'))).toBe(0)
	for (const none of [null, '', ' ', 'soon']) expect(retryAfterMs(none)).toBeNull()
})

test('an answer no wait can change isn’t tried again; no answer at all is, a few times', async () => {
	for (const status of [400, 401, 403]) expect((await waits(refused(status))).waited).toEqual([])
	expect((await waits(refused(null))).waited).toEqual([2000, 4000, 8000])
})

test('the status and Retry-After are read out of Wrangler’s output', () => {
	const said = (out: string) => {
		const { status, retryAfter } = wranglerError('failed', out)
		return [status, retryAfter]
	}
	expect(said('\x1b[31m✘ \x1b[41;31m[\x1b[41;97mERROR\x1b[41;31m]\x1b[0m Failed to fetch /accounts/x/r2/buckets/app-data/objects/v2/a-503.json - 429: Too Many Requests;')).toEqual([429, null])
	expect(said('Failed to fetch /accounts/x/r2/buckets/b/objects/k - 502: Bad Gateway;\n  The API responded with a "Retry-After" header indicating you should wait 12 second(s) before retrying.')).toEqual([502, 12_000])
	expect(said('You are not logged in. 429 files')).toEqual([null, null])
})

/** An upload of three files to a bucket and a data host that are maps here: `answer` can refuse a put with Wrangler's output. */
function fakeUpload(answer: (key: string, times: number) => string | undefined = () => undefined, options: { jobs?: number; dryRun?: boolean } = {}) {
	const dir = dataset([{ path: 'index.json', body: '{}' }, { path: 'a.json', body: '[1]' }, { path: 'b.json', body: '[2]' }])
	onTestFinished(() => rmSync(dir, { recursive: true, force: true }))
	const stored = new Map<string, Buffer>()
	const asked = new Map<string, number>()
	const waited: number[] = []
	let running = 0
	let most = 0
	const run = async (args: string[]) => {
		if (args[2] === 'domain') return `domain: ${site.data.host}\nenabled: Yes`
		const key = args[3].replace(`${site.data.bucket}/`, '')
		asked.set(key, (asked.get(key) ?? 0) + 1)
		most = Math.max(most, ++running)
		await new Promise((done) => setTimeout(done, 2))
		running--
		const refusal = answer(key, asked.get(key)!)
		if (refusal) throw wranglerError(`wrangler failed: ${refusal}`, refusal)
		stored.set(key, readFileSync(args[args.indexOf('--file') + 1]))
		return ''
	}
	const request = async (url: string) => {
		const body = stored.get(new URL(url).pathname.slice(1))
		if (!body) return new Response(null, { status: 404 })
		return new Response(null, { headers: { 'content-length': String(body.length), etag: `"${createHash('md5').update(body).digest('hex')}"` } })
	}
	const go = () => upload(dir, { site, log: () => {}, run, request, wait: async (ms: number) => void waited.push(ms), random: () => 1, ...options })
	return { dir, go, asked, waited, stored, most: () => most }
}
const slowDown = 'Failed to fetch /accounts/x/r2/buckets/app-data/objects/k - 429: Too Many Requests;'

test('an upload that’s told to slow down waits and sends every file', async () => {
	const { go, asked, waited, stored } = fakeUpload((key, times) => (key === 'v2/a.json' && times < 4 ? slowDown : undefined))
	expect((await go()).uploaded.sort()).toEqual(['a.json', 'b.json', 'index.json', 'manifest.json'])
	expect([asked.get('v2/a.json'), asked.get('v2/b.json'), waited]).toEqual([4, 1, [2000, 4000, 8000]])
	expect([...stored.keys()].slice(-2)).toEqual(['v2/index.json', 'v2/manifest.json'])
})

test('an upload that gives up says how to resume, and the next run sends only the rest', async () => {
	let down = true
	const { dir, go, asked, stored } = fakeUpload((key) => (down && key === 'v2/a.json' ? slowDown : undefined))
	const error: Error = await go().then(() => new Error('it passed'), (e) => e)
	expect(error.message).toContain('429: Too Many Requests')
	expect(error.message).toContain('already on the data host are skipped')
	expect(error.message).toContain(`node apps/bench/deploy/upload-data.mjs ${dir} --jobs 1`)
	// The version can't be opened yet: what names its files isn't there.
	expect([...stored.keys()]).toEqual(['v2/b.json'])
	down = false
	expect((await go()).skipped).toBe(1)
	expect(asked.get('v2/b.json')).toBe(1)
})

test('three files upload at a time unless --jobs says otherwise, and the way to resume keeps what was asked', async () => {
	expect(JOBS).toBe(3)
	const one = fakeUpload(undefined, { jobs: 1 })
	await one.go()
	expect(one.most()).toBe(1)
	expect(howToResume('/data/v2', { jobs: 8, status: 429 })).toMatch(/upload-data\.mjs \/data\/v2 --jobs 4$/)
	expect(howToResume('/data/v2')).toMatch(/ --jobs 3$/)
	expect(howToResume("/my data/it's", { dryRun: true })).toContain(`'/my data/it'\\''s' --dry-run --jobs 3`)
})

test('ids are taken out of Wrangler’s output before it’s printed', () => {
	expect(redact('/accounts/0123456789abcdef0123456789abcdef/workers')).toBe('/accounts/<id>/workers')
})

test('the upload goes ahead only when the data host is connected to the bucket, and turned on', () => {
	const listing = `Listing custom domains connected to bucket 'app-data'...
domain:           other.example.com
enabled:          Yes
ownership_status: active

domain:           data.kit.example.com
enabled:          Yes
ownership_status: active
ssl_status:       active`
	expect(servesHost(listing, 'data.kit.example.com')).toBe(true)
	expect(servesHost(listing, 'kit.example.com')).toBe(false)
	expect(servesHost(listing.replace(/(kit\.example\.com\nenabled:\s+)Yes/, '$1No'), 'data.kit.example.com')).toBe(false)
	expect(servesHost(`domain:\x1b[37m\x1b[39m   \x1b[90mdata.kit.example.com\x1b[39m\nenabled:  \x1b[90mYes\x1b[39m`, 'data.kit.example.com')).toBe(true)
	expect(servesHost('There are no custom domains connected to this bucket.', 'data.kit.example.com')).toBe(false)
})

/** Every package.json in the repo outside node_modules, as paths from the repo's root. */
function packageFiles(dir: string, root = dir): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		if (e.isDirectory()) return ['node_modules', '.git', '.claude', 'dist', 'out'].includes(e.name) ? [] : packageFiles(join(dir, e.name), root)
		return e.name === 'package.json' ? [relative(root, join(dir, e.name))] : []
	})
}

test('every npm project in the repo pins exact versions and runs no install scripts', () => {
	const root = join(import.meta.dirname, '../../..')
	const workspaces: string[] = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).workspaces
	const inWorkspace = (dir: string) => workspaces.some((w) => new RegExp(`^${w.replace('*', '[^/]+')}$`).test(dir))
	// A package.json outside the root's workspaces is its own project: the root .npmrc doesn't reach it.
	const projects = packageFiles(root)
		.map((p) => p.replace(/\/?package\.json$/, ''))
		.filter((dir) => dir === '' || !inWorkspace(dir))
		// Test fixtures that are data, not projects anyone installs.
		.filter((dir) => !/(^|\/)(fixtures?|__fixtures__)(\/|$)/.test(dir))
	expect(projects).toContain('apps/bench/deploy')
	for (const dir of projects) {
		const npmrc = join(root, dir, '.npmrc')
		expect(existsSync(npmrc), `${dir || '.'}/.npmrc`).toBe(true)
		const settings = readFileSync(npmrc, 'utf8')
		for (const line of ['save-exact=true', 'ignore-scripts=true', 'engine-strict=true']) expect(settings, `${dir || '.'}/.npmrc: ${line}`).toMatch(new RegExp(`^${line}$`, 'm'))
	}
})

// The deploy's build, as CI's deploy job runs it but under another base path, on every pull request: the root pages
// build (they import the kit's tokens) and the page's theme files are all under the base path and in the build.
test('builds the site under a base path, with every theme file under it', async () => {
	const out = mkdtempSync(join(tmpdir(), 'bench-site-'))
	try {
		const site = checkSite({ ...readSite(), base: '/nested/demo/', search: undefined })
		await buildSite(site, { outDir: out, data: null })
		const pub = join(out, 'public')
		for (const page of ['index.html', '404.html', 'robots.txt', 'sitemap.xml', 'llms.txt', 'nested/demo/index.html']) expect(existsSync(join(pub, page)), page).toBe(true)
		// The landing page is at the root, with the host's own address.
		const landing = readFileSync(join(pub, 'index.html'), 'utf8')
		expect(landing).toContain(`<link rel="canonical" href="https://${site.host}/" />`)
		expect(readFileSync(join(pub, '_headers'), 'utf8')).toMatch(/^\/nested\/demo\/\*\n  X-Robots-Tag: noindex$/m)
		// Its demos' own page is kept out of search too, by its header and in the page.
		expect(readFileSync(join(pub, '_headers'), 'utf8')).toMatch(/^\/demos\n  X-Robots-Tag: noindex$/m)
		expect(readFileSync(join(pub, 'demos.html'), 'utf8')).toContain('<meta name="robots" content="noindex" />')
		expect(landing).not.toContain('noindex')
		// The agent prompt's docs index is a page this deploy has.
		expect(landing).toContain(`https://${site.host}/llms.txt`)
		expect(landing).not.toContain('docs/index.md')
		const html = readFileSync(join(pub, 'nested/demo/index.html'), 'utf8')
		const map = JSON.parse(/<script type="application\/json" id="parasol-theme-sheets">([^<]*)<\/script>/.exec(html)?.[1] ?? '{}')
		const sheets = Object.entries((map.sheets ?? {}) as Record<string, string>)
		const { themes, base } = JSON.parse(readFileSync(join(import.meta.dirname, '../../../packages/tokens/generated/theme-boot.json'), 'utf8'))
		expect(sheets.map(([id]) => id).sort()).toEqual(themes.filter((t: string) => !base.includes(t)).sort())
		for (const [id, url] of sheets) {
			expect(url, id).toMatch(/^\/nested\/demo\/assets\//)
			expect(existsSync(join(pub, url)), url).toBe(true)
		}
		// What the live check reads out of the pages and chunks is every script and stylesheet in the app's build,
		// and names no file that isn't there.
		const app = `https://${site.host}${site.base}`
		const found = new Set<string>()
		const next = [app]
		for (let url = next.pop(); url; url = next.pop()) {
			const path = new URL(url).pathname
			const text = readFileSync(join(pub, path.endsWith('/') ? `${path}index.html` : path), 'utf8')
			for (const file of filesNamedIn(text, url, app, site)) if (!found.has(file)) found.add(file), next.push(file)
		}
		const built = readdirSync(join(pub, 'nested/demo/assets')).filter((f) => /\.(js|css)$/.test(f))
		expect([...found].map((url) => url.slice(`${app}assets/`.length)).sort()).toEqual(built.sort())
	} finally {
		rmSync(out, { recursive: true, force: true })
	}
}, 120_000)
