/**
 * What first-load.spec.ts, site-load.spec.ts and entry-js.spec.ts share: a production build made
 * with Vite's API, a static server that compresses as a host would, the slow network and CPU a first
 * visit is measured under, the windows it is measured in, the paint and layout-shift probe, and the
 * table each spec prints (and adds to the GitHub job summary).
 */
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import type { BrowserContextOptions, CDPSession, Page } from '@playwright/test'

export const REPO = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../..')

/**
 * The network a first visit is measured on (about a slow home connection) and how much slower the CPU
 * is. `LOAD_CPU` sets another CPU slowdown, to see locally what a slower runner would.
 */
export const SLOW = { downMbps: 10, upMbps: 5, rttMs: 40, cpu: Number(process.env.LOAD_CPU) || 4 }

/** The windows a first visit is measured in: a laptop's, and a phone's (a 3x screen, touch). */
export const WINDOWS = {
	desktop: { viewport: { width: 1280, height: 800 } },
	phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
} satisfies Record<string, BrowserContextOptions>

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
 * Serves a build, and `data` at `dataAt` (/data/), brotli-compressed when the browser accepts it, as
 * a static host would: a folder's index.html, a folder's address without its `/` sent to it with
 * one, and anything else a 404 (with the nearest 404.html, if the build has one). Each file is
 * compressed once and kept, so a warm-up visit keeps compression time out of the measured ones.
 *
 * `smallest` is for a spec that measures sizes or load times: the build's files get the strongest
 * setting, as a build step would precompress them (data files a lighter one, as a server compressing
 * them once would). That takes seconds for an app's main file on its first visit, so without it they
 * get a quick setting.
 *
 * A data file asked for with `?pieces=<n>&gap=<ms>` comes in n pieces, uncompressed: the first at
 * once, the rest only once `release()` is called, `gap` ms apart (0: all together). A spec picks
 * when the rows arrive and how fast, rather than leaving it to the machine.
 */
export async function serve(dist: string, data?: string, { dataAt = '/data/', smallest = false } = {}) {
	const packed = new Map<string, Promise<Buffer>>()
	let opened!: () => void
	let gate = new Promise<void>((r) => (opened = r))
	const release = () => opened()
	const paced = async (res: ServerResponse, body: Buffer, pieces: number, gap: number) => {
		const size = Math.ceil(body.length / pieces)
		res.setHeader('Content-Length', String(body.length))
		res.write(body.subarray(0, size))
		await gate
		for (let i = 1; i < pieces; i++) {
			if (gap) await new Promise((r) => setTimeout(r, gap))
			res.write(body.subarray(i * size, (i + 1) * size))
		}
		res.end()
	}
	const inside = (dir: string, rest: string) => {
		const root = normalize(dir + sep)
		const file = normalize(join(root, rest))
		return file.startsWith(root) ? file : null
	}
	const isFile = (file: string | null) => !!file && existsSync(file) && statSync(file).isFile()
	/** The file for an address, a redirect to add its `/`, or the 404 page. */
	const resolveUrl = (url: string): { file: string | null; status: number; location?: string } => {
		const path = decodeURIComponent(url.split('?')[0])
		if (data && path.startsWith(dataAt)) {
			const file = inside(data, path.slice(dataAt.length))
			return isFile(file) ? { file, status: 200 } : { file: null, status: 404 }
		}
		const file = inside(dist, path.endsWith('/') ? `${path}index.html` : path)
		if (isFile(file)) return { file, status: 200 }
		if (!path.endsWith('/') && isFile(inside(dist, `${path}/index.html`))) return { file: null, status: 307, location: `${path}/` }
		// The nearest 404.html: in the address's folder, then each folder above it.
		const dirs = path.split('/').slice(0, -1)
		for (let n = dirs.length; n > 0; n--) {
			const page = inside(dist, `${dirs.slice(0, n).join('/')}/404.html`)
			if (isFile(page)) return { file: page, status: 404 }
		}
		return { file: null, status: 404 }
	}
	const handle = async (req: IncomingMessage, res: ServerResponse) => {
		let at: ReturnType<typeof resolveUrl> = { file: null, status: 404 }
		try {
			at = resolveUrl(req.url ?? '/')
		} catch {
			// A malformed address is a 404 like any other.
		}
		res.statusCode = at.status
		if (at.location) res.setHeader('Location', at.location)
		const file = at.file
		if (!file) return res.end()
		const ext = extname(file).toLowerCase()
		res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream')
		res.setHeader('Cache-Control', 'no-cache')
		res.setHeader('Vary', 'Accept-Encoding')
		let body: Buffer = readFileSync(file)
		const ask = new URLSearchParams((req.url ?? '').split('?')[1] ?? '')
		if (data && file.startsWith(normalize(data + sep)) && ask.has('pieces')) return paced(res, body, Number(ask.get('pieces')), Number(ask.get('gap') ?? 0))
		if (!PACKED.has(ext) && /\bbr\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
			const quality = !file.startsWith(dist) ? 9 : smallest ? constants.BROTLI_MAX_QUALITY : 4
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
	return {
		url: `http://127.0.0.1:${port}/`,
		/** Lets the paced data files go on; the next ones asked for wait again. */
		release: () => {
			release()
			gate = new Promise<void>((r) => (opened = r))
		},
		close: () => {
			release()
			return new Promise<void>((done) => server.close(() => done()))
		},
	}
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

/** What vitals() keeps in the page's `window.__load`. Times are ms from navigation. */
export type Vitals = {
	/** First contentful paint. */
	fcp: number
	/** The latest largest-contentful-paint candidate, and what it is. */
	lcp: number
	lcpOf: string
	/** Every layout shift not caused by input, summed (stricter than CLS's worst five-second window), and the biggest ones' elements. */
	shift: number
	shifts: { at: number; value: number; nodes: string[] }[]
	/** When each element with an `elementtiming` attribute painted, by its value. */
	painted: Record<string, number>
	longest: number
	longTasks: number
	lastLongTask: number
}

/**
 * An init script (page.addInitScript) that keeps the page's paints, layout shifts and long tasks in
 * `window.__load` (Vitals) from navigation on. A spec's own probe adds its fields to the same object.
 */
export function vitals() {
	const at = { fcp: 0, lcp: 0, lcpOf: '', shift: 0, shifts: [] as { at: number; value: number; nodes: string[] }[], painted: {} as Record<string, number>, longest: 0, longTasks: 0, lastLongTask: 0 }
	;(window as any).__load = at
	/** An element as `tag#id.first-class`, a text node as its element's name and ` text`. */
	const name = (n: Node | null | undefined): string => {
		if (n instanceof Element) return `${n.localName}${n.id ? `#${n.id}` : ''}${n.classList.length ? `.${n.classList[0]}` : ''}`
		return n?.parentElement ? `${name(n.parentElement)} text` : String(n?.nodeName ?? '?')
	}
	const watch = (type: string, each: (e: any) => void) => {
		try {
			new PerformanceObserver((list) => list.getEntries().forEach(each)).observe({ type, buffered: true })
		} catch {
			// A browser without this entry type measures the rest.
		}
	}
	watch('paint', (e) => {
		if (e.name === 'first-contentful-paint') at.fcp = e.startTime
	})
	watch('largest-contentful-paint', (e) => {
		at.lcp = e.startTime
		at.lcpOf = name(e.element)
	})
	watch('layout-shift', (e) => {
		if (e.hadRecentInput) return
		at.shift += e.value
		at.shifts.push({ at: e.startTime, value: e.value, nodes: (e.sources ?? []).map((s: any) => name(s.node)) })
	})
	watch('element', (e) => {
		if (e.identifier) at.painted[e.identifier] = e.renderTime || e.loadTime
	})
	watch('longtask', (e) => {
		at.longest = Math.max(at.longest, e.duration)
		at.longTasks++
		at.lastLongTask = e.startTime + e.duration
	})
}

/**
 * Waits until the page settles: no request in flight (as `cdp`, from throttle(), sees them), and no
 * request finished and no long task for `quietMs`, or `maxMs` has passed. Long tasks are read from
 * the page's `__load.lastLongTask`, which vitals() keeps.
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

/**
 * Records a Chromium trace from now, on `cdp` (from throttle()), and returns a function that stops it and sums the style
 * work on the page's main thread up to the User Timing mark `until`: style recalculation (`UpdateLayoutTree`, DevTools'
 * "Recalculate style") and stylesheet parsing (`ParseAuthorStyleSheet`). Call it once the mark is set.
 */
export async function styleWork(cdp: CDPSession, until: string) {
	const events: { name: string; ph: string; ts: number; dur?: number; pid: number; tid: number; args?: any }[] = []
	cdp.on('Tracing.dataCollected', (e) => events.push(...(e.value as typeof events)))
	await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing', transferMode: 'ReportEvents' })
	return async () => {
		const done = new Promise<void>((resolve) => cdp.once('Tracing.tracingComplete', () => resolve()))
		await cdp.send('Tracing.end')
		await done
		const mark = events.find((e) => e.name === until && e.ph !== 'e')
		if (!mark) throw new Error(`the trace has no ${until} mark`)
		// The page's main thread: where the mark was set.
		const main = (e: (typeof events)[number]) => e.pid === mark.pid && e.tid === mark.tid && e.ts <= mark.ts && e.ph === 'X'
		const sum = (name: string) => events.filter((e) => e.name === name && main(e)).reduce((n, e) => n + (e.dur ?? 0) / 1000, 0)
		return { recalcMs: sum('UpdateLayoutTree'), recalcs: events.filter((e) => e.name === 'UpdateLayoutTree' && main(e)).length, parseMs: sum('ParseAuthorStyleSheet') }
	}
}

/** The page's Resource Timing entries, for fetched(). */
export const resources = (page: Page) =>
	page.evaluate(() =>
		performance.getEntriesByType('resource').map((e) => {
			const r = e as PerformanceResourceTiming
			return { name: r.name, startTime: r.startTime, responseEnd: r.responseEnd, encodedBodySize: r.encodedBodySize, decodedBodySize: r.decodedBodySize }
		}),
	)

/** `withHeaders`: the size came from sizer(), so it counts the response's headers too. */
type Entry = { name: string; startTime?: number; responseEnd: number; encodedBodySize: number; decodedBodySize: number; withHeaders?: boolean }

/**
 * Resource Timing gives no sizes for a file from another host unless it sends Timing-Allow-Origin
 * (a data host may not): this fills them in from what `cdp` (from throttle()) saw arrive. The bytes
 * as sent then include the response's headers.
 */
export function sizer(cdp: CDPSession) {
	const urls = new Map<string, string>()
	const got = new Map<string, { sent: number; unpacked: number }>()
	cdp.on('Network.requestWillBeSent', (e) => urls.set(e.requestId, e.request.url))
	cdp.on('Network.dataReceived', (e) => {
		const url = urls.get(e.requestId)
		if (url) got.set(url, { sent: got.get(url)?.sent ?? 0, unpacked: (got.get(url)?.unpacked ?? 0) + e.dataLength })
	})
	cdp.on('Network.loadingFinished', (e) => {
		const url = urls.get(e.requestId)
		if (url) got.set(url, { sent: e.encodedDataLength, unpacked: got.get(url)?.unpacked ?? 0 })
	})
	return (entries: Entry[]): Entry[] =>
		entries.map((e) => {
			const seen = got.get(e.name)
			return e.encodedBodySize || !seen ? e : { ...e, encodedBodySize: seen.sent, decodedBodySize: seen.unpacked, withHeaders: true }
		})
}

/** Files the page fetched whose path (or whole address) passes `test`, and their bytes (as sent, and unpacked), from the Resource Timing entries that finished by `by` ms. */
export function fetched(entries: Entry[], test: (path: string, url: string) => boolean, by = Infinity) {
	const hits = entries.filter((e) => e.responseEnd <= by && test(new URL(e.name).pathname, e.name))
	return { files: hits.length, bytes: hits.reduce((n, e) => n + e.encodedBodySize, 0), raw: hits.reduce((n, e) => n + e.decodedBodySize, 0), withHeaders: hits.filter((e) => e.withHeaders).length }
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
