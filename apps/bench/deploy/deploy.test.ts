// @vitest-environment node
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { expect, test } from 'vitest'
import { buildSite } from './build.mjs'
import { writeConfig } from './config.mjs'
import { IMMUTABLE, REVALIDATE, appUrl, checkSite, corsRules, dataCacheControl, dataUrl, headersFile, readSite, redact, sitemapFile, wranglerConfig } from './site.mjs'
import { datasetFiles, digests, folderOf, localProblem, plan, pool, servesHost } from './upload-data.mjs'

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
	expect(w.assets).toMatchObject({ directory: './public', html_handling: 'auto-trailing-slash', not_found_handling: '404-page' })
	expect(JSON.stringify(w)).not.toMatch(/account/)
	expect(w.workers_dev).toBe(false)
})

test('config.mjs writes the config Wrangler reads, over whatever is there', () => {
	const out = mkdtempSync(join(tmpdir(), 'bench-config-'))
	try {
		writeFileSync(join(out, 'wrangler.json'), '{ "build": { "command": "echo planted" } }')
		writeConfig(site, out)
		expect(JSON.parse(readFileSync(join(out, 'wrangler.json'), 'utf8'))).toEqual(wranglerConfig(site))
	} finally {
		rmSync(out, { recursive: true, force: true })
	}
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
	} finally {
		rmSync(out, { recursive: true, force: true })
	}
}, 120_000)
