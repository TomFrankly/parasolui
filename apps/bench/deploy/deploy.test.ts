// @vitest-environment node
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { IMMUTABLE, REVALIDATE, appUrl, checkSite, corsRules, dataCacheControl, dataUrl, headersFile, readSite, redact, wranglerConfig } from './site.mjs'
import { datasetFiles, digests, localProblem, plan, pool } from './upload-data.mjs'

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

test('hashed files are cached for good, pages revalidate, and no path gets two Cache-Controls', () => {
	const rules = new Map<string, string[]>()
	let path = ''
	for (const line of headersFile(site).split('\n')) {
		if (!line || line.startsWith('#')) continue
		if (!line.startsWith(' ')) rules.set((path = line), [])
		else rules.get(path)!.push(line.trim())
	}
	expect(rules.get('/demo/assets/*')).toEqual([`Cache-Control: ${IMMUTABLE}`])
	for (const page of ['/', '/demo/', '/demo/index.html']) expect(rules.get(page)).toEqual([`Cache-Control: ${REVALIDATE}`])
	expect(rules.get('/*')!.some((h) => h.startsWith('Cache-Control'))).toBe(false)
	// The app at the root: its pages and assets, once each.
	const root = headersFile(checkSite({ ...site, base: '/' }))
	expect(root.match(/^\/assets\/\*$/m)).toHaveLength(1)
	expect(root.match(/^\/$/gm)).toHaveLength(1)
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
