// @vitest-environment node
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { benchData, checkFolder, serveFolder } from './bench-data.mjs'

const top = mkdtempSync(join(tmpdir(), 'bench-data-'))
const dir = join(top, 'data')
mkdirSync(dir)
writeFileSync(join(top, 'secret.txt'), 'outside')
writeFileSync(join(dir, 'index.json'), '{}')
writeFileSync(join(dir, 'a.txt'), '0123456789')
writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ version: 't', entries: [{ path: 'a.txt', size: 9 }, { path: 'gone.json', size: 1 }] }))

let server: Server
let base = ''
beforeAll(async () => {
	const serve = serveFolder(dir)
	server = createServer((req, res) => serve(req, res, () => ((res.statusCode = 404), res.end())))
	await new Promise<void>((done) => server.listen(0, done))
	base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => server.close())

test('a folder is checked against its manifest', () => {
	expect(checkFolder(dir)).toEqual(['wrong size: a.txt (10, manifest 9)', 'missing: gone.json'])
	expect(checkFolder(top)).toEqual([`no manifest.json in ${top}`])
})

test('a folder’s media list is checked too', () => {
	const at = mkdtempSync(join(tmpdir(), 'bench-media-'))
	writeFileSync(join(at, 'index.json'), '{}')
	writeFileSync(join(at, 'a.webp'), '0123')
	const media = JSON.stringify({ entries: [{ path: 'a.webp', size: 4 }, { path: 'b.webp', size: 1 }] })
	writeFileSync(join(at, 'media.json'), media)
	writeFileSync(join(at, 'manifest.json'), JSON.stringify({ version: 't', entries: [{ path: 'media.json', size: media.length }], media: { path: 'media.json', files: 2, bytes: 5 } }))
	expect(checkFolder(at)).toEqual(['missing: b.webp'])
})

test('BENCH_DATA_URL is an address, or a folder from where npm ran', () => {
	expect(benchData({ BENCH_DATA_URL: 'https://cdn.example/bench/' })).toEqual({ url: 'https://cdn.example/bench' })
	expect(benchData({ BENCH_DATA_URL: 'data', INIT_CWD: top })).toEqual({ dir })
	expect(benchData({}).dir).toMatch(/apps[/\\]bench[/\\]data$/)
})

test('serves files in the folder, with ranges, and nothing outside it', async () => {
	const get = (path: string, headers: Record<string, string> = {}) => fetch(base + path, { headers })
	expect(await (await get('/a.txt')).text()).toBe('0123456789')
	const part = await get('/a.txt', { range: 'bytes=2-4' })
	expect([part.status, await part.text(), part.headers.get('content-range')]).toEqual([206, '234', 'bytes 2-4/10'])
	expect((await get('/a.txt', { range: 'bytes=20-' })).status).toBe(416)
	expect((await get('/%2e%2e/secret.txt')).status).toBe(404)
	expect((await get('/%E0%A4%A')).status).toBe(404)
})
