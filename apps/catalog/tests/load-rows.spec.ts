/**
 * 100,000 rows loaded in parts (loadRows from @parasolui/views/load-rows) into a table, in a
 * production build of a small app (perf/entry-apps/rows) on a 4x slower CPU (perf/first-load.ts
 * SLOW): the file is read and parsed in a worker, and each part goes in and is drawn inside a
 * frame. From the first rows drawn until the last part is in, no main-thread task may pass 50 ms (a
 * long task, which holds up a key press or a scroll): unsorted, sorted by a date (few values) or a
 * name (one a row), searched, sorted and scrolled down with the rest arriving all together or
 * slowly once the test lets them in, with a row's page open full, and a matrix of every grouping ×
 * layout × page open or not (also held to a total time against the same layout ungrouped). It prints the long tasks, the first rows' time and the whole
 * load's. The tasks before the first rows (the app starting, the first part and its first drawing)
 * are printed apart and not held to it: they're the page loading, as with any first load
 * (first-load.spec.ts). The `load` project runs these nightly and with `full-e2e`, not on every PR.
 */
import { expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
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
			makers: [`maker:m${i % 40}`, `maker:m${(i * 3) % 40}`].filter((m, j, a) => a.indexOf(m) === j),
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

// One test after another in one worker (the project runs no file in parallel), the rest still run when one fails.

let dist = ''
let data = ''
/** The whole rows in the first of the paced file's 40 pieces: those in before the test lets the rest in. */
let firstPiece = 0
let site: Awaited<ReturnType<typeof serve>>
/**
 * The first piece in, before the test lets the rest come: as many of its rows as the reader has
 * handed on. It hands rows on 2,000 or more at a time, so the piece's last few may wait for the next.
 */
const firstIn = (tab: Page) =>
	expect
		.poll(async () => Number((await tab.getByTestId('view-progress').textContent())?.match(/^([\d,]+) of/)?.[1].replaceAll(',', '') ?? 0), { timeout: 60_000 })
		.toBeGreaterThanOrEqual(Math.min(firstPiece, 2000))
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
		await firstIn(page)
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

/**
 * Every way of grouping × every layout that groups × a row's page open or not, each paced the same
 * (the file in 40 pieces 60 ms apart, the first in before the test lets the rest in), each held to
 * no long task while the rest come, and to a total no more than CEILING times the same layout's
 * ungrouped load. Each round of review had found one more combination slow; this covers them all.
 */
const GROUPINGS: [string, string][] = [
	['none', ''],
	['choice', 'gen'],
	['multi-choice', 'type'],
	['date', 'seen'],
	['number', 's0'],
	['relation', 'makers'],
]
const LAYOUTS = ['table', 'list', 'board'] as const
/** How much longer than the ungrouped load a grouped one may take to take the rest in. */
const CEILING = 2
/**
 * What the matrix has measured this run, in the project's output folder rather than in memory: a
 * failed test starts a new worker, and the cases after it still need the ungrouped times. The
 * ungrouped cases run first for each layout and page, and the first case starts the file afresh.
 */
type Measured = { ungrouped: Record<string, number>; rows: string[][] }
const measuredAt = () => join(test.info().project.outputDir, 'load-rows-matrix.json')
const measured = (): Measured => (existsSync(measuredAt()) ? JSON.parse(readFileSync(measuredAt(), 'utf8')) : { ungrouped: {}, rows: [] })
const note = (m: Measured) => {
	mkdirSync(test.info().project.outputDir, { recursive: true })
	writeFileSync(measuredAt(), JSON.stringify(m))
}

for (const layout of LAYOUTS)
	for (const page of [false, true])
		for (const [grouping, field] of GROUPINGS) {
			// A board always groups: by its first choice when the view names none.
			const name = `${layout}, grouped by ${grouping === 'none' ? (layout === 'board' ? 'none (its first choice)' : 'nothing') : `a ${grouping}`}${page ? ", a row's page open" : ''}`
			test(`matrix: ${name}: no long task while the rest come, and not much slower than ungrouped`, async ({ page: tab }) => {
				test.setTimeout(150_000)
				await tab.addInitScript(probe)
				const cdp = await throttle(tab, false)
				await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
				const src = encodeURIComponent(`/data/works.ndjson?pieces=40&gap=60`)
				await tab.goto(`${site.url}rows.html?src=${src}&total=${ROWS}&kind=${layout}${field ? `&group=${field}` : ''}`)
				await firstIn(tab)
				const item = tab.getByTestId('item-page')
				if (page) {
					if (layout === 'table') {
						const cell = tab.locator('[data-cell][data-field="name"]').nth(3)
						await cell.hover()
						await cell.getByTestId('open-row').click()
					} else await tab.getByTestId(layout === 'list' ? 'list-item' : 'card').nth(3).click()
					await expect(item).toBeVisible()
				}
				// Settled: the page's own first drawing isn't the load's.
				await tab.waitForTimeout(1000)
				const shown = page ? await item.elementHandle() : null
				const released = await tab.evaluate(() => performance.now())
				site.release()
				const loaded = await tab.evaluate(() => (window as any).__loaded.then(() => performance.now()))
				await expect(tab.getByTestId('view-progress')).toHaveCount(0)
				const at = await tab.evaluate(() => (window as any).__load as { tasks: { start: number; duration: number }[] })
				const long = at.tasks.filter((t) => t.start >= released && t.start <= loaded && t.duration > LONG_MS)
				const took = loaded - released
				const key = `${layout}${page}`
				const m = layout === LAYOUTS[0] && !page && !field ? { ungrouped: {}, rows: [] } : measured()
				if (!field) m.ungrouped[key] = took
				const base = m.ungrouped[key]
				const row = [layout, grouping, page ? 'open' : '-', ms(took), base && field ? `${(took / base).toFixed(1)}x` : '', long.map((t) => ms(t.duration)).join(', ') || 'none']
				m.rows.push(row)
				note(m)
				console.log(`| ${row.join(' | ')} |`)
				// The same page, never drawn again for a part.
				if (shown) expect(await item.elementHandle().then((h) => h?.evaluate((el, was) => el === was, shown))).toBe(true)
				expect(long).toEqual([])
				if (base && field) expect(took, `${ms(took)} against ${ms(base)} ungrouped`).toBeLessThanOrEqual(CEILING * base)
			})
		}

test.afterAll(() => {
	const { rows: matrix } = measured()
	if (matrix.length) report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts: the matrix (4x CPU, rest of the rows from when they're let in)`, ['Layout', 'Grouped by', 'Page', 'Rest took', 'Against ungrouped', 'Long tasks'], matrix)
})

/** A row's page open full while the rest of the rows come (open beside the view is in the matrix). */
const OPEN: [string, boolean, string][] = [['full', true, '']]

for (const [where, full, query] of OPEN) {
	test(`a row's page open ${where} while the rest of the rows come: no long task`, async ({ page }) => {
		test.setTimeout(120_000)
		await page.addInitScript(probe)
		const cdp = await throttle(page, false)
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
		const src = encodeURIComponent(`/data/works.ndjson?pieces=40&gap=60`)
		await page.goto(`${site.url}rows.html?src=${src}&total=${ROWS}${query}`)
		await firstIn(page)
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
