/**
 * 100,000 rows loaded in parts (loadRows from @parasolui/views/load-rows) into a table, in a
 * production build of a small app (perf/entry-apps/rows) on a 4x slower CPU (perf/first-load.ts
 * SLOW): the file is read and parsed in a worker, and each part goes in and is drawn inside a
 * frame. From the first rows drawn until the last part is in, no main-thread task may pass 50 ms (a
 * long task, which holds up a key press or a scroll): unsorted, sorted by a date (few values) or a
 * name (one a row), searched, grouped (a table, a list and a board), sorted and scrolled down with
 * the rest arriving all together or slowly once the test lets them in, and with a row's page open
 * beside the view (a plain or a grouped table) or full. It prints the long tasks, the first rows' time and the whole
 * load's. The tasks before the first rows (the app starting, the first part and its first drawing)
 * are printed apart and not held to it: they're the page loading, as with any first load
 * (first-load.spec.ts). The `load` project runs these nightly and with `full-e2e`, not on every PR.
 */
import { expect, test } from '@playwright/test'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { REPO, buildApp, ms, removeBuild, report, serve, throttle } from './perf/first-load'

const APPS = resolve(REPO, 'apps/catalog/tests/perf/entry-apps')

const ROWS = 100_000
/** A long task: longer than this holds up input enough to notice. */
const LONG_MS = 50

/** Rows for the app's fields (a made-up museum catalog), one a line. */
function ndjson(n: number): string {
	const types = ['wood', 'clay', 'glass', 'wool', 'paper', 'silk', 'gold', 'bronze']
	const lines: string[] = []
	for (let i = 0; i < n; i++) {
		const values = {
			name: `Work ${i + 1}`,
			no: i + 1,
			type: [types[i % 8], types[(i * 7) % 8]].filter((t, j, a) => a.indexOf(t) === j),
			gen: `g${1 + Math.floor((i * 5) / n)}`,
			s0: 20 + (i % 130),
			s1: 20 + ((i * 3) % 130),
			s2: 20 + ((i * 7) % 130),
			s3: 20 + ((i * 11) % 130),
			s4: 20 + ((i * 13) % 130),
			s5: 20 + ((i * 17) % 130),
			seen: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
			favorite: i % 3 === 0,
		}
		lines.push(JSON.stringify({ id: `p${i + 1}`, values }))
	}
	return lines.join('\n')
}

/** Runs in the page before its own scripts: every long task, and when the first rows are drawn. */
function probe() {
	const at = { firstRows: 0, tasks: [] as { start: number; duration: number }[] }
	;(window as any).__load = at
	new PerformanceObserver((list) => {
		for (const e of list.getEntries()) at.tasks.push({ start: Math.round(e.startTime), duration: Math.round(e.duration) })
	}).observe({ type: 'longtask', buffered: true })
	const rows = new MutationObserver(() => {
		if (!document.querySelector('[data-row-id]')) return
		rows.disconnect()
		requestAnimationFrame(() => setTimeout(() => (at.firstRows = performance.now()), 0))
	})
	rows.observe(document, { childList: true, subtree: true })
}

test.describe.configure({ mode: 'serial' })

let dist = ''
let data = ''
/** The whole rows in the first of the paced file's 40 pieces: those in before the test lets the rest in. */
let firstPiece = 0
let site: Awaited<ReturnType<typeof serve>>
test.beforeAll(async () => {
	test.setTimeout(240_000)
	dist = await buildApp(APPS, 'rows.html')
	data = mkdtempSync(join(tmpdir(), 'parasol-rows-'))
	const file = Buffer.from(ndjson(ROWS))
	writeFileSync(join(data, 'works.ndjson'), file)
	firstPiece = file.subarray(0, Math.ceil(file.length / 40)).toString().split('\n').length - 1
	site = await serve(dist, data)
})
test.afterAll(async () => {
	await site?.close()
	removeBuild(dist)
	removeBuild(data)
})

/** The view as it loads: as the rows come, sorted by a date (few values) or a name (one a row), and searched. */
const VIEWS: [string, string][] = [
	['', ''],
	['sorted by Seen', 'sort=-seen'],
	['sorted by Name', 'sort=name'],
	['searched', `q=${encodeURIComponent('work 1')}`],
	// Grouped: each part goes into its groups, and the layout draws from them by place.
	['grouped by Generation', 'group=gen'],
	['in a list, grouped by Generation', 'kind=list&group=gen'],
	['on a board, grouped by Generation', 'kind=board&group=gen'],
]

for (const [what, query] of VIEWS) {
	test(`${ROWS.toLocaleString('en-US')} rows in parts${what ? `, ${what}` : ''}: no long task once the first rows show`, async ({ page }) => {
		test.setTimeout(120_000)
		await page.addInitScript(probe)
		await throttle(page)
		const started = Date.now()
		await page.goto(`${site.url}rows.html?src=/data/works.ndjson&total=${ROWS}${query ? `&${query}` : ''}`)
		// The count is the whole load's from the first part.
		await expect(page.getByTestId('view-progress')).toContainText(`of ${ROWS.toLocaleString('en-US')} rows loaded`, { timeout: 30_000 })
		const loaded = await page.evaluate(() => (window as any).__loaded.then((n: number) => ({ n, at: performance.now() })))
		const at = await page.evaluate(() => (window as any).__load as { firstRows: number; tasks: { start: number; duration: number }[] })
		const during = at.tasks.filter((t) => t.start >= at.firstRows && t.start <= loaded.at)
		report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts${what ? `, ${what}` : ''} (4x CPU)`, ['What', 'Took'], [
			['First rows drawn', ms(at.firstRows)],
			['Last part in', ms(loaded.at)],
			['Long tasks before the first rows', at.tasks.filter((t) => t.start < at.firstRows).map((t) => ms(t.duration)).join(', ') || 'none'],
			['Long tasks while the rest came', during.map((t) => `${ms(t.duration)} (${ms(t.start - at.firstRows)} in)`).join(', ') || 'none'],
			['Test time', ms(Date.now() - started)],
		])
		expect(loaded.n).toBe(ROWS)
		await expect(page.getByTestId('view-progress')).toHaveCount(0)
		expect(during.filter((t) => t.duration > LONG_MS)).toEqual([])
	})
}

/** How the rest of the rows arrive once the view is scrolled: all together (a part every frame), or in pieces 150 ms apart. */
const PACES: [string, number][] = [
	['fast', 0],
	['slow', 150],
]

for (const [pace, gap] of PACES) {
	test(`rows sorted in above the screen leave the first row seen where it is, with no long task: parts arriving ${pace}`, async ({ page }) => {
		test.setTimeout(120_000)
		await page.addInitScript(probe)
		// The CPU slowed, the network not: the server paces the file itself, the first piece (2,500 rows) at once and the rest once scrolled.
		const cdp = await throttle(page, false)
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
		const src = encodeURIComponent(`/data/works.ndjson?pieces=40&gap=${gap}`)
		await page.goto(`${site.url}rows.html?src=${src}&total=${ROWS}&sort=-seen`)
		await expect(page.getByTestId('view-progress')).toBeVisible({ timeout: 30_000 })
		await expect(page.locator('[data-row-id]').first()).toBeVisible()
		const scroller = page.locator('.dv-scroll')
		// Every part of the first piece in, so none moves the rows while they're read.
		await expect(page.getByTestId('view-progress')).toContainText(`${firstPiece.toLocaleString('en-US')} of`, { timeout: 60_000 })
		await scroller.evaluate((el) => {
			;(window as any).__wheeled = new Promise((done) => el.addEventListener('scrollend', () => done(true), { once: true }))
		})
		await page.mouse.move(640, 400)
		await page.mouse.wheel(0, 3000)
		await page.evaluate(() => (window as any).__wheeled)
		// The first row seen below the header, and where it is. (Rows sorted in on the screen, below
		// it, push the rest down, as they would anywhere: only those above are held off.)
		const seen = () =>
			scroller.evaluate((el) => {
				const row = document.elementFromPoint(innerWidth / 2, el.querySelector('[role=row]')!.getBoundingClientRect().bottom + 2)?.closest('[data-row-id]')
				return row ? `${row.getAttribute('data-row-id')} at ${Math.round(row.getBoundingClientRect().top)}` : null
			})
		const before = await seen()
		expect(before).toBeTruthy()
		const scrolled = await page.evaluate(() => performance.now())
		site.release()
		const loaded = await page.evaluate(() => (window as any).__loaded.then(() => performance.now()))
		await expect(page.getByTestId('view-progress')).toHaveCount(0)
		expect(await seen()).toBe(before)
		const at = await page.evaluate(() => (window as any).__load as { firstRows: number; tasks: { start: number; duration: number }[] })
		const during = at.tasks.filter((t) => t.start >= scrolled && t.start <= loaded)
		report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts, sorted by Seen, scrolled down, parts arriving ${pace} (4x CPU)`, ['What', 'Took'], [
			['Rows let in at', ms(scrolled)],
			['Last part in', ms(loaded)],
			['Long tasks once scrolled', during.map((t) => ms(t.duration)).join(', ') || 'none'],
		])
		expect(during.filter((t) => t.duration > LONG_MS)).toEqual([])
	})
}

/** A row's page open while the rest of the rows come: beside the view, full, and beside a grouped table. */
const OPEN: [string, boolean, string][] = [
	['beside the view', false, ''],
	['full', true, ''],
	['beside a table grouped by Generation', false, '&group=gen'],
]

for (const [where, full, query] of OPEN) {
	test(`a row's page open ${where} while the rest of the rows come: no long task`, async ({ page }) => {
		test.setTimeout(120_000)
		await page.addInitScript(probe)
		const cdp = await throttle(page, false)
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
		const src = encodeURIComponent(`/data/works.ndjson?pieces=40&gap=60`)
		await page.goto(`${site.url}rows.html?src=${src}&total=${ROWS}${query}`)
		await expect(page.getByTestId('view-progress')).toContainText(`${firstPiece.toLocaleString('en-US')} of`, { timeout: 60_000 })
		const name = page.locator('[data-cell][data-field="name"]').nth(3)
		await name.hover()
		await name.getByTestId('open-row').click()
		const item = page.getByTestId('item-page')
		await expect(item).toBeVisible()
		if (full) await item.getByTestId('page-mode').click()
		// Settled: the page's own first drawing isn't the load's.
		await page.waitForTimeout(1000)
		const shown = await item.elementHandle()
		const opened = await page.evaluate(() => performance.now())
		site.release()
		const loaded = await page.evaluate(() => (window as any).__loaded.then(() => performance.now()))
		await expect(page.getByTestId('view-progress')).toHaveCount(0)
		// The same page, never drawn again for a part.
		expect(await item.elementHandle().then((h) => h?.evaluate((el, was) => el === was, shown))).toBe(true)
		const at = await page.evaluate(() => (window as any).__load as { firstRows: number; tasks: { start: number; duration: number }[] })
		const during = at.tasks.filter((t) => t.start >= opened && t.start <= loaded)
		report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts, a row's page open ${where} (4x CPU)`, ['What', 'Took'], [
			['Rows let in at', ms(opened)],
			['Last part in', ms(loaded)],
			['Long tasks while the rest came', during.map((t) => ms(t.duration)).join(', ') || 'none'],
		])
		expect(during.filter((t) => t.duration > LONG_MS)).toEqual([])
	})
}
