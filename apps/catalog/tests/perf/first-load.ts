/**
 * What first-load.spec.ts and entry-js.spec.ts share: a production build made with Vite's API, a
 * static server that compresses as a host would, the slow network and CPU a first visit is measured
 * under, and the table each spec prints (and adds to the GitHub job summary).
 */
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import type { CDPSession, Page } from '@playwright/test'

export const REPO = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../..')

/** The network a first visit is measured on (about a slow home connection) and how much slower the CPU is. */
export const SLOW = { downMbps: 10, upMbps: 5, rttMs: 40, cpu: 4 }

/** Builds the Vite app in `root` (its own vite.config) into a new temporary folder and returns it. */
export async function buildApp(root: string, input?: string): Promise<string> {
	const { build } = await import('vite')
	const outDir = mkdtempSync(join(tmpdir(), 'parasol-build-'))
	await build({
		root,
		configFile: existsSync(join(root, 'vite.config.ts')) ? join(root, 'vite.config.ts') : false,
		logLevel: 'warn',
		build: { outDir, emptyOutDir: true, reportCompressedSize: false, chunkSizeWarningLimit: Infinity, ...(input ? { rollupOptions: { input: join(root, input) } } : {}) },
	})
	return outDir
}

export const removeBuild = (dir: string) => rmSync(dir, { recursive: true, force: true })

const TYPES: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.ndjson': 'application/x-ndjson',
	'.svg': 'image/svg+xml',
	'.txt': 'text/plain; charset=utf-8',
	'.vtt': 'text/vtt',
	'.webp': 'image/webp',
	'.jpg': 'image/jpeg',
	'.png': 'image/png',
	'.woff2': 'font/woff2',
	'.mp4': 'video/mp4',
}
/** Already compressed: sent as they are. */
const PACKED = new Set(['.webp', '.jpg', '.png', '.woff2', '.mp4'])
const brotli = promisify(brotliCompress)

/**
 * Serves a build, and `data` at /data, brotli-compressed when the browser accepts it. The build's
 * files get the strongest setting, as a build step would precompress them; data files a lighter
 * one, as a server compressing them once would. Each file is compressed once and kept, so a
 * warm-up visit keeps compression time out of the measured ones.
 */
export async function serve(dist: string, data?: string) {
	const packed = new Map<string, Promise<Buffer>>()
	const fileFor = (url: string) => {
		const path = decodeURIComponent(url.split('?')[0])
		const [dir, rest] = data && path.startsWith('/data/') ? [data, path.slice('/data'.length)] : [dist, path === '/' ? '/index.html' : path]
		const root = normalize(dir + sep)
		const file = normalize(join(root, rest))
		return file.startsWith(root) && existsSync(file) && statSync(file).isFile() ? file : null
	}
	const handle = async (req: IncomingMessage, res: ServerResponse) => {
		let file: string | null = null
		try {
			file = fileFor(req.url ?? '/')
		} catch {
			// A malformed address is a 404 like any other.
		}
		if (!file) {
			res.statusCode = 404
			return res.end()
		}
		const ext = extname(file).toLowerCase()
		res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream')
		res.setHeader('Cache-Control', 'no-cache')
		res.setHeader('Vary', 'Accept-Encoding')
		let body: Buffer = readFileSync(file)
		if (!PACKED.has(ext) && /\bbr\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
			const quality = file.startsWith(dist) ? constants.BROTLI_MAX_QUALITY : 9
			if (!packed.has(file)) packed.set(file, brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } }))
			body = await packed.get(file)!
			res.setHeader('Content-Encoding', 'br')
		}
		res.setHeader('Content-Length', String(body.length))
		res.end(req.method === 'HEAD' ? undefined : body)
	}
	const server = createServer((req, res) => void handle(req, res))
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
	const { port } = server.address() as AddressInfo
	return { url: `http://127.0.0.1:${port}/`, close: () => new Promise<void>((done) => server.close(() => done())) }
}

/** Turns the page's cache off and, with `slow`, puts it on the slow network and CPU. Call before it navigates; the session it returns reports the page's requests. */
export async function throttle(page: Page, slow = true) {
	const cdp = await page.context().newCDPSession(page)
	await cdp.send('Network.enable')
	await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
	if (!slow) return cdp
	await cdp.send('Network.emulateNetworkConditions', {
		offline: false,
		latency: SLOW.rttMs,
		downloadThroughput: (SLOW.downMbps * 1e6) / 8,
		uploadThroughput: (SLOW.upMbps * 1e6) / 8,
	})
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW.cpu })
	return cdp
}

/**
 * Waits until the page settles: no request in flight (as `cdp`, from throttle(), sees them), and no
 * request finished and no long task for `quietMs`, or `maxMs` has passed. Long tasks are read from
 * the page's `__load.lastLongTask`, which the spec's probe keeps.
 */
export function settler(cdp: CDPSession) {
	let inFlight = 0
	let lastNet = Date.now()
	cdp.on('Network.requestWillBeSent', () => inFlight++)
	for (const done of ['Network.loadingFinished', 'Network.loadingFailed'] as const)
		cdp.on(done, () => {
			inFlight--
			lastNet = Date.now()
		})
	return async (page: Page, quietMs = 2000, maxMs = 120_000) => {
		const until = Date.now() + maxMs
		while (Date.now() < until) {
			const quietPage = await page.evaluate((q) => performance.now() - ((window as any).__load?.lastLongTask ?? 0) > q, quietMs)
			if (inFlight <= 0 && Date.now() - lastNet > quietMs && quietPage) return
			await page.waitForTimeout(250)
		}
	}
}

/** The page's Resource Timing entries, for fetched(). */
export const resources = (page: Page) =>
	page.evaluate(() =>
		performance.getEntriesByType('resource').map((e) => {
			const r = e as PerformanceResourceTiming
			return { name: r.name, responseEnd: r.responseEnd, encodedBodySize: r.encodedBodySize, decodedBodySize: r.decodedBodySize }
		}),
	)

/** Files the page fetched whose path passes `test`, and their bytes (as sent, and unpacked), from the Resource Timing entries that finished by `by` ms. */
export function fetched(entries: { name: string; responseEnd: number; encodedBodySize: number; decodedBodySize: number }[], test: (path: string) => boolean, by = Infinity) {
	const hits = entries.filter((e) => e.responseEnd <= by && test(new URL(e.name).pathname))
	return { files: hits.length, bytes: hits.reduce((n, e) => n + e.encodedBodySize, 0), raw: hits.reduce((n, e) => n + e.decodedBodySize, 0) }
}

export const median = (all: number[]) => [...all].sort((a, b) => a - b)[all.length >> 1]
export const kb = (bytes: number) => `${(bytes / 1024).toLocaleString('en-US', { maximumFractionDigits: 1 })} KB`
export const ms = (n: number) => `${Math.round(n).toLocaleString('en-US')} ms`

/** Prints a Markdown table, and adds it to the GitHub job summary when there is one. */
export function report(title: string, head: string[], rows: string[][]) {
	const md = [`### ${title}`, '', `| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`), ''].join('\n')
	console.log(md)
	if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`)
}
