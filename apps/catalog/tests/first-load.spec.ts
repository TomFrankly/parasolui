/**
 * A first-time visit to the bench (apps/bench): a production build, served brotli-compressed, opened
 * with an empty cache on a slow network and a 4x slower CPU (perf/first-load.ts SLOW). It records
 * how long until the first rows show, until the view answers a key press (↓, sent the moment the
 * rows show), the JS, CSS and data fetched before the first rows, the time spent recalculating
 * style before them (from a Chromium trace), and the longest main-thread task until the page goes
 * quiet. Budgets: FIRST_LOAD in perf/budgets.ts, one set per dataset. The theme picker (behind the
 * sidebar's Theme, imported through the `@parasolui/ui/theme-picker` barrel) must load after the
 * first rows, never with them: a lock on its leaving the first load, whatever the JS budget allows.
 * What it shares with the view's later parts (Switch, Badge, SettingRow) stays in the first load,
 * never fetched as files of their own, so the later parts don't wait for more files than they did.
 *
 * The data is BENCH_DATA_URL's folder (relative to the repo), or apps/bench/fixture when it's unset,
 * as in CI. A dataset is known by its manifest's `version`; one without budgets is measured and
 * printed, not checked. FIRST_LOAD_RUNS sets the measured runs (median; default 3).
 *
 * FIRST_LOAD_URL measures a deployed bench instead (its address, like https://example.com/demo/):
 * nothing is built or served, the data is whatever that app fetches, and the network between here
 * and the host adds to the throttled one.
 *
 * A second test, in WebKit, opens a long page of text in the same build and checks that a look
 * (Settings › Appearance) costs next to nothing to restyle.
 */
import { expect, test, webkit, type Browser } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { FIRST_LOAD, type FirstLoad } from './perf/budgets'
import { REPO, SLOW, WINDOWS, buildApp, fetched, kb, median, ms, removeBuild, report, resources, serve, settler, sizer, styleWork, throttle, vitals } from './perf/first-load'

const LIVE = process.env.FIRST_LOAD_URL?.trim()
const given = process.env.BENCH_DATA_URL?.trim()
const remote = !LIVE && !!given && /^https?:\/\//i.test(given)
const DATA = LIVE || remote ? '' : resolve(REPO, given || 'apps/bench/fixture')
const RUNS = Number(process.env.FIRST_LOAD_RUNS ?? 3)
/** No request in flight and no long task for this long: the page has settled. */
const QUIET_MS = 2000

const isJs = (path: string) => path.endsWith('.js')
const isCss = (path: string) => path.endsWith('.css')
/** The theme picker's chunk (ThemeMenu loads it once the rows have drawn). */
const THEME_PICKER = /\/assets\/theme-picker-[\w-]+\.js$/
/** What the picker shares with the view's later parts, kept in the first load (theme-picker/picker-code): never a file of its own. */
const KEPT = /\/assets\/(switch|badge|SettingRow)-[\w-]+\.(js|css)$/
/** Data is the JSON in the folder the app fetched its manifest from, on whatever host. */
const dataIn = (manifest: string) => {
	const folder = manifest.slice(0, manifest.lastIndexOf('/') + 1)
	return (path: string, url: string) => !!manifest && url.startsWith(folder) && /\.(nd)?json$/.test(path)
}

/** Runs in the page before its own scripts, after vitals() (long tasks): when the first rows paint, and when ↓ is answered. */
function probe() {
	const at = Object.assign((window as any).__load, { firstRows: 0, keySent: 0, keyAnswered: 0 })
	const painted = (then: () => void) => requestAnimationFrame(() => setTimeout(then, 0))
	const rows = new MutationObserver(() => {
		if (!document.querySelector('[data-row-id]')) return
		rows.disconnect()
		painted(() => {
			at.firstRows = performance.now()
			performance.mark('first-rows')
		})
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

/** The view's later parts, by their User Timing mark (`parasol:<mark>`, ui/src/lazy.svelte.ts). */
const LATER = [
	['menus', 'Menus and dialogs ready'],
	['panels', 'Toolbar panels ready'],
	['pages', 'Row pages ready'],
	['editor', 'Page editor ready'],
] as const
type Later = (typeof LATER)[number][0]

type Run = {
	ready: Record<Later, number>
	firstRows: number
	keyAnswered: number
	keyDelay: number
	longest: number
	longTasks: number
	js: ReturnType<typeof fetched>
	css: ReturnType<typeof fetched>
	data: ReturnType<typeof fetched>
	/** Style recalculation and stylesheet parsing before the first rows (ms, on the slowed CPU), from the trace. */
	style: { recalcMs: number; recalcs: number; parseMs: number }
	manifest: string
	/** When the theme picker's chunk was asked for (ms; 0: never, by the time the page settled). */
	themePicker: number
	/** Files of what must stay in the first load (KEPT) that were fetched on their own. */
	keptApart: string[]
}

async function visit(browser: Browser, url: string, slow: boolean): Promise<Run> {
	const context = await browser.newContext(WINDOWS.desktop)
	const page = await context.newPage()
	try {
		await page.addInitScript(vitals)
		await page.addInitScript(probe)
		const cdp = await throttle(page, slow)
		const settle = settler(cdp)
		const sized = sizer(cdp)
		const traced = await styleWork(cdp, 'first-rows')
		await page.goto(url)
		await page.waitForFunction(() => (window as any).__load.firstRows > 0, null, { timeout: 120_000 })
		const style = await traced()
		await page.keyboard.press('ArrowDown')
		await page.waitForFunction(() => (window as any).__load.keyAnswered > 0, null, { timeout: 60_000 })
		// Long tasks until the page settles.
		await settle(page, QUIET_MS)
		const at = await page.evaluate(() => (window as any).__load)
		// When each later part was in (0: never, by the time the page settled).
		const ready = await page.evaluate((names) => Object.fromEntries(names.map((n) => [n, performance.getEntriesByName(`parasol:${n}`)[0]?.startTime ?? 0])), LATER.map(([n]) => n))

		const entries = sized(await resources(page))
		const manifest = entries.find((e) => new URL(e.name).pathname.endsWith('/manifest.json'))?.name ?? ''
		const themePicker = await page.evaluate((source) => performance.getEntriesByType('resource').find((e) => new RegExp(source).test(new URL(e.name).pathname))?.startTime ?? 0, THEME_PICKER.source)
		const keptApart = entries.map((e) => new URL(e.name).pathname).filter((path) => KEPT.test(path))
		return {
			ready: ready as Record<Later, number>,
			manifest,
			themePicker,
			keptApart,
			firstRows: at.firstRows,
			keyAnswered: at.keyAnswered,
			keyDelay: at.keyAnswered - at.keySent,
			longest: at.longest,
			longTasks: at.longTasks,
			js: fetched(entries, isJs, at.firstRows),
			css: fetched(entries, isCss, at.firstRows),
			data: fetched(entries, dataIn(manifest), at.firstRows),
			style,
		}
	} finally {
		await context.close()
	}
}

test.describe('the bench’s first load', () => {
	test.describe.configure({ timeout: 20 * 60_000 })
	test.skip(remote, 'BENCH_DATA_URL is an address: set FIRST_LOAD_URL to the app that reads it, or BENCH_DATA_URL to a folder')

	let dist = ''
	let server: Awaited<ReturnType<typeof serve>> | undefined
	let url = LIVE ?? ''
	test.beforeAll(async () => {
		if (LIVE) return
		test.setTimeout(5 * 60_000)
		dist = await buildApp(join(REPO, 'apps/bench'))
		server = await serve(dist, DATA, { smallest: true })
		url = server.url
	})
	test.afterAll(async () => {
		await server?.close()
		if (dist) removeBuild(dist)
	})

	test('on a slow network and CPU, first rows, the first key press, bytes and long tasks stay within budget', async ({ browser }) => {
		// Unthrottled, not measured: the server compresses each file once, here (a host's edge caches them).
		const warm = await visit(browser, url, false)
		let dataset: string
		if (LIVE) {
			expect(warm.manifest, `the app at ${LIVE} fetched no manifest.json`).not.toBe('')
			dataset = String((await (await fetch(warm.manifest)).json()).version)
		} else {
			const manifest = join(DATA, 'manifest.json')
			expect(existsSync(manifest), `${manifest} (BENCH_DATA_URL)`).toBe(true)
			dataset = String(JSON.parse(readFileSync(manifest, 'utf8')).version)
		}
		const runs: Run[] = []
		for (let i = 0; i < RUNS; i++) runs.push(await visit(browser, url, true))

		const m = (f: (r: Run) => number) => median(runs.map(f))
		const got: FirstLoad = {
			firstRowsMs: m((r) => r.firstRows),
			keyAnsweredMs: m((r) => r.keyAnswered),
			jsKB: m((r) => r.js.bytes) / 1024,
			cssKB: m((r) => r.css.bytes) / 1024,
			styleMs: m((r) => r.style.recalcMs),
			dataKB: m((r) => r.data.bytes) / 1024,
			longestTaskMs: m((r) => r.longest),
			laterReadyMs: m((r) => Math.max(...LATER.map(([n]) => r.ready[n] || Infinity))),
		}
		const budget = FIRST_LOAD[dataset]
		const each = (f: (r: Run) => number) => `runs: ${runs.map((r) => ms(f(r))).join(', ')}`
		const files = (f: ReturnType<typeof fetched>) => `${f.files} files, ${kb(f.raw)} unpacked${f.withHeaders ? `; ${f.withHeaders} from another host counted with their response headers` : ''}`
		const limit = (n: number | undefined, as: (n: number) => string) => (n === undefined ? '–' : as(n))
		report(
			`Bench first load${LIVE ? ` at ${LIVE}` : ''}: ${dataset}, ${SLOW.downMbps} Mbps, ${SLOW.rttMs} ms RTT, CPU ${SLOW.cpu}x slower (median of ${RUNS})`,
			['Measure', 'Median', 'Budget', 'Detail'],
			[
				['First rows', ms(got.firstRowsMs), limit(budget?.firstRowsMs, ms), each((r) => r.firstRows)],
				['View answers ↓ (pressed at first rows)', ms(got.keyAnsweredMs), limit(budget?.keyAnsweredMs, ms), `${each((r) => r.keyAnswered)}; ${ms(m((r) => r.keyDelay))} after the key`],
				['JS before first rows (brotli)', kb(got.jsKB * 1024), limit(budget?.jsKB, (n) => kb(n * 1024)), files(runs[0].js)],
				['CSS before first rows (brotli)', kb(got.cssKB * 1024), limit(budget?.cssKB, (n) => kb(n * 1024)), files(runs[0].css)],
				['Style recalculation before first rows', ms(got.styleMs), limit(budget?.styleMs, ms), `${each((r) => r.style.recalcMs)}; ${m((r) => r.style.recalcs)} recalcs; stylesheets parsed in ${ms(m((r) => r.style.parseMs))}`],
				['Data before first rows (brotli)', kb(got.dataKB * 1024), limit(budget?.dataKB, (n) => kb(n * 1024)), files(runs[0].data)],
				['Longest main-thread task', ms(got.longestTaskMs), limit(budget?.longestTaskMs, ms), `${each((r) => r.longest)}; ${m((r) => r.longTasks)} long tasks`],
				['Toasts, ⌘Z undo, selection bar ready', ms(got.firstRowsMs), '–', 'with the rows (not loaded later)'],
				...LATER.map(([n, label]) => [label, runs.every((r) => r.ready[n]) ? ms(m((r) => r.ready[n])) : 'not loaded', '–', `${ms(m((r) => r.ready[n] - r.firstRows))} after first rows`]),
				['Theme picker asked for', runs.every((r) => r.themePicker) ? ms(m((r) => r.themePicker)) : 'not loaded', 'after first rows', `${ms(m((r) => r.themePicker - r.firstRows))} after first rows`],
				['All later parts ready', ms(got.laterReadyMs), limit(budget?.laterReadyMs, ms), each((r) => Math.max(...LATER.map(([n]) => r.ready[n] || Infinity)))],
			],
		)
		// Not a budget: the picker is back in the first load (or no longer loads after it) whatever the bytes say.
		for (const r of runs) {
			expect(r.themePicker, 'the theme picker’s chunk loads by the time the page settles').toBeGreaterThan(0)
			expect(r.themePicker, 'the theme picker’s chunk is asked for after the first rows, not with them').toBeGreaterThan(r.firstRows)
			expect(r.keptApart, 'Switch, Badge and SettingRow stay in the first load, not files the later parts wait for').toEqual([])
		}
		if (!budget) {
			test.info().annotations.push({ type: 'no budget', description: `no FIRST_LOAD budget for dataset “${dataset}”; measured only` })
			return
		}
		expect.soft(got.firstRowsMs, 'first rows (ms)').toBeLessThanOrEqual(budget.firstRowsMs)
		expect.soft(got.keyAnsweredMs, 'view answers ↓ (ms)').toBeLessThanOrEqual(budget.keyAnsweredMs)
		expect.soft(got.jsKB, 'JS before first rows (KB, brotli)').toBeLessThanOrEqual(budget.jsKB)
		expect.soft(got.cssKB, 'CSS before first rows (KB, brotli)').toBeLessThanOrEqual(budget.cssKB)
		expect.soft(got.styleMs, 'style recalculation before first rows (ms)').toBeLessThanOrEqual(budget.styleMs)
		expect.soft(got.dataKB, 'data before first rows (KB, brotli)').toBeLessThanOrEqual(budget.dataKB)
		expect.soft(got.longestTaskMs, 'longest main-thread task (ms)').toBeLessThanOrEqual(budget.longestTaskMs)
		expect.soft(got.laterReadyMs, 'all later parts ready (ms)').toBeLessThanOrEqual(budget.laterReadyMs)
	})

	// A look's rules reach the whole page, so one WebKit can't rule out early (one in `@scope`, or one that ends in
	// `:is(…)`) is tried on every element, and a long page then takes about 4 times as long with a look on. A ratio of the
	// page to itself, the two taken in turn, so a slow machine slows both.
	test('WebKit: a long page takes no longer to restyle with a look on', async () => {
		test.skip(!!LIVE, 'measured on a build of its own')
		const browser = await webkit.launch()
		try {
			const page = await browser.newPage({ viewport: WINDOWS.phone.viewport })
			await page.goto(`${server!.url}#/artworks`)
			await page.getByText('A Sunday on La Grande Jatte').first().click()
			const editor = page.locator('.ProseMirror').first()
			await expect(editor.locator('p').first()).toBeVisible()
			await editor.evaluate((el: HTMLElement) => {
				const part = '<h2>A section</h2><p>Some <strong>bold</strong> and <em>italic</em> text with <a href="https://example.org/">a link</a>.</p><ul><li><p>One</p><ul><li><p>Nested <em>point</em></p></li></ul></li><li><p>Two</p></li></ul><blockquote><p>A quote</p></blockquote>'
				const data = new DataTransfer()
				data.setData('text/html', part.repeat(100))
				el.focus()
				getSelection()!.selectAllChildren(el)
				el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
			})
			await expect.poll(() => page.locator('*').count()).toBeGreaterThan(2000)
			const took = await page.evaluate(async () => {
				const root = document.documentElement
				const last = [...document.querySelectorAll('.ProseMirror p')].at(-1)!
				const LOOK = { layout: 'inset', sidebar: 'window', 'pane-shadow': 'soft', edges: 'lit', backdrop: 'mesh', 'backdrop-strength': 'medium', panels: 'glass', grain: 'on' }
				const sheet = document.head.appendChild(document.createElement('style'))
				sheet.textContent = ':root { --restyle: 1 }'
				const times: Record<'on' | 'off', number[]> = { on: [], off: [] }
				for (let i = 0; i < 24; i++) {
					const on = i % 2 === 0
					for (const [k, v] of Object.entries(LOOK)) if (on) root.setAttribute(`data-parasol-${k}`, v)
					else root.removeAttribute(`data-parasol-${k}`)
					getComputedStyle(last).color
					await new Promise((r) => setTimeout(r, 20))
					// WebKit's clock ticks in whole milliseconds, so five at a time. A stylesheet turned on or off restyles the page.
					const from = performance.now()
					for (let n = 0; n < 5; n++) {
						sheet.disabled = !sheet.disabled
						getComputedStyle(last).color
					}
					times[on ? 'on' : 'off'].push((performance.now() - from) / 5)
				}
				return times
			})
			const [on, off] = [median(took.on), median(took.off)]
			console.log(`A long page restyled in WebKit: ${on.toFixed(1)} ms with a look on, ${off.toFixed(1)} ms without`)
			expect(on / off, `${on.toFixed(1)} ms with a look on, ${off.toFixed(1)} ms without`).toBeLessThan(1.6)
		} finally {
			await browser.close()
		}
	})
})
