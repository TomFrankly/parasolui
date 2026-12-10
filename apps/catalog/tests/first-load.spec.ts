/**
 * A first-time visit to the bench (apps/bench): a production build, served brotli-compressed, opened
 * with an empty cache on a slow network and a 4x slower CPU (perf/first-load.ts SLOW). It records
 * how long until the first rows show, until the view answers a key press (↓, sent the moment the
 * rows show), the JS and data fetched before the first rows, and the longest main-thread task
 * until the page goes quiet. Budgets: FIRST_LOAD in perf/budgets.ts, one set per dataset.
 *
 * The data is BENCH_DATA_URL's folder (relative to the repo), or apps/bench/fixture when it's unset,
 * as in CI. A dataset is known by its manifest's `version`; one without budgets is measured and
 * printed, not checked. FIRST_LOAD_RUNS sets the measured runs (median; default 3).
 */
import { expect, test, type Browser } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FIRST_LOAD, type FirstLoad } from './perf/budgets'
import { REPO, SLOW, buildApp, fetched, kb, median, ms, removeBuild, report, resources, serve, settler, throttle } from './perf/first-load'

const given = process.env.BENCH_DATA_URL?.trim()
const remote = !!given && /^https?:\/\//i.test(given)
const DATA = remote ? '' : resolve(REPO, given || 'apps/bench/fixture')
const RUNS = Number(process.env.FIRST_LOAD_RUNS ?? 3)
/** No request in flight and no long task for this long: the page has settled. */
const QUIET_MS = 2000

const isJs = (path: string) => path.endsWith('.js')
const isData = (path: string) => path.startsWith('/data/') && /\.(nd)?json$/.test(path)

/** Runs in the page before its own scripts: when the first rows paint, when ↓ is answered, and every long task. */
function probe() {
	const at = { firstRows: 0, keySent: 0, keyAnswered: 0, longest: 0, longTasks: 0, lastLongTask: 0 }
	;(window as any).__load = at
	const painted = (then: () => void) => requestAnimationFrame(() => setTimeout(then, 0))
	new PerformanceObserver((list) => {
		for (const e of list.getEntries()) {
			at.longest = Math.max(at.longest, e.duration)
			at.longTasks++
			at.lastLongTask = e.startTime + e.duration
		}
	}).observe({ type: 'longtask', buffered: true })
	const rows = new MutationObserver(() => {
		if (!document.querySelector('[data-row-id]')) return
		rows.disconnect()
		painted(() => (at.firstRows = performance.now()))
	})
	rows.observe(document, { childList: true, subtree: true })
	// ↓ with focus nowhere goes to the page's view: a table marks the cell it moved to, other layouts select the row.
	addEventListener(
		'keydown',
		(e) => {
			at.keySent = e.timeStamp
			const check = () => (document.querySelector('[data-cell].focus, [data-row-id][aria-selected="true"]') ? painted(() => (at.keyAnswered = performance.now())) : requestAnimationFrame(check))
			check()
		},
		{ capture: true, once: true },
	)
}

type Run = { firstRows: number; keyAnswered: number; keyDelay: number; longest: number; longTasks: number; js: ReturnType<typeof fetched>; data: ReturnType<typeof fetched> }

async function visit(browser: Browser, url: string, slow: boolean): Promise<Run> {
	const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
	const page = await context.newPage()
	try {
		await page.addInitScript(probe)
		const settle = settler(await throttle(page, slow))
		await page.goto(url)
		await page.waitForFunction(() => (window as any).__load.firstRows > 0, null, { timeout: 120_000 })
		await page.keyboard.press('ArrowDown')
		await page.waitForFunction(() => (window as any).__load.keyAnswered > 0, null, { timeout: 60_000 })
		// Long tasks until the page settles.
		await settle(page, QUIET_MS)
		const at = await page.evaluate(() => (window as any).__load)
		const entries = await resources(page)
		return {
			firstRows: at.firstRows,
			keyAnswered: at.keyAnswered,
			keyDelay: at.keyAnswered - at.keySent,
			longest: at.longest,
			longTasks: at.longTasks,
			js: fetched(entries, isJs, at.firstRows),
			data: fetched(entries, isData, at.firstRows),
		}
	} finally {
		await context.close()
	}
}

test.describe('the bench’s first load', () => {
	test.describe.configure({ timeout: 20 * 60_000 })
	test.skip(remote, 'BENCH_DATA_URL is an address; this spec serves a folder itself')

	let dist = ''
	let server: Awaited<ReturnType<typeof serve>> | undefined
	test.beforeAll(async () => {
		test.setTimeout(5 * 60_000)
		dist = await buildApp(join(REPO, 'apps/bench'))
		server = await serve(dist, DATA)
	})
	test.afterAll(async () => {
		await server?.close()
		if (dist) removeBuild(dist)
	})

	test('on a slow network and CPU, first rows, the first key press, bytes and long tasks stay within budget', async ({ browser }) => {
		const manifest = join(DATA, 'manifest.json')
		expect(existsSync(manifest), `${manifest} (BENCH_DATA_URL)`).toBe(true)
		const dataset = String(JSON.parse(readFileSync(manifest, 'utf8')).version)

		// Unthrottled, not measured: the server compresses each file once, here.
		await visit(browser, server!.url, false)
		const runs: Run[] = []
		for (let i = 0; i < RUNS; i++) runs.push(await visit(browser, server!.url, true))

		const m = (f: (r: Run) => number) => median(runs.map(f))
		const got: FirstLoad = {
			firstRowsMs: m((r) => r.firstRows),
			keyAnsweredMs: m((r) => r.keyAnswered),
			jsKB: m((r) => r.js.bytes) / 1024,
			dataKB: m((r) => r.data.bytes) / 1024,
			longestTaskMs: m((r) => r.longest),
		}
		const budget = FIRST_LOAD[dataset]
		const each = (f: (r: Run) => number) => `runs: ${runs.map((r) => ms(f(r))).join(', ')}`
		const files = (f: ReturnType<typeof fetched>) => `${f.files} files, ${kb(f.raw)} unpacked`
		const limit = (n: number | undefined, as: (n: number) => string) => (n === undefined ? '–' : as(n))
		report(
			`Bench first load: ${dataset}, ${SLOW.downMbps} Mbps, ${SLOW.rttMs} ms RTT, CPU ${SLOW.cpu}x slower (median of ${RUNS})`,
			['Measure', 'Median', 'Budget', 'Detail'],
			[
				['First rows', ms(got.firstRowsMs), limit(budget?.firstRowsMs, ms), each((r) => r.firstRows)],
				['View answers ↓ (pressed at first rows)', ms(got.keyAnsweredMs), limit(budget?.keyAnsweredMs, ms), `${each((r) => r.keyAnswered)}; ${ms(m((r) => r.keyDelay))} after the key`],
				['JS before first rows (brotli)', kb(got.jsKB * 1024), limit(budget?.jsKB, (n) => kb(n * 1024)), files(runs[0].js)],
				['Data before first rows (brotli)', kb(got.dataKB * 1024), limit(budget?.dataKB, (n) => kb(n * 1024)), files(runs[0].data)],
				['Longest main-thread task', ms(got.longestTaskMs), limit(budget?.longestTaskMs, ms), `${each((r) => r.longest)}; ${m((r) => r.longTasks)} long tasks`],
			],
		)
		if (!budget) {
			test.info().annotations.push({ type: 'no budget', description: `no FIRST_LOAD budget for dataset “${dataset}”; measured only` })
			return
		}
		expect.soft(got.firstRowsMs, 'first rows (ms)').toBeLessThanOrEqual(budget.firstRowsMs)
		expect.soft(got.keyAnsweredMs, 'view answers ↓ (ms)').toBeLessThanOrEqual(budget.keyAnsweredMs)
		expect.soft(got.jsKB, 'JS before first rows (KB, brotli)').toBeLessThanOrEqual(budget.jsKB)
		expect.soft(got.dataKB, 'data before first rows (KB, brotli)').toBeLessThanOrEqual(budget.dataKB)
		expect.soft(got.longestTaskMs, 'longest main-thread task (ms)').toBeLessThanOrEqual(budget.longestTaskMs)
	})
})
