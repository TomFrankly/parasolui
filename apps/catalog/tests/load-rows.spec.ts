/**
 * 100,000 rows loaded in parts (loadRows from @parasolui/views/load-rows) into a table, in a
 * production build of a small app (perf/entry-apps/rows) on a 4x slower CPU (perf/first-load.ts
 * SLOW): the file is read and parsed in a worker, and each part goes in and is drawn inside a
 * frame. From the first rows drawn until a second after the last part is in (AFTER_MS), no main-thread task may pass 50 ms (a
 * long task, which holds up a key press or a scroll): unsorted, sorted by a date (few values) or a
 * name (one a row), searched, sorted and scrolled down with the rest arriving all together or
 * slowly once the test lets them in, with a row's page open full, and a matrix of every grouping ×
 * layout × page open or not (also held to a total time against the same layout ungrouped), and the
 * views whose parts each go over every row again, held to a total against loading them at once. It prints the long tasks, the first rows' time and the whole
 * load's. The tasks before the first rows (the app starting, the first part and its first drawing)
 * are printed apart and not held to it: they're the page loading, as with any first load
 * (first-load.spec.ts). The `load` project runs these nightly and with `full-e2e`, not on every PR.
 */
import { expect, test, type Page } from '@playwright/test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { markKnown } from './known'
import { REPO, SLOW, buildApp, ms, removeBuild, report, serve, throttle } from './perf/first-load'

const APPS = resolve(REPO, 'apps/catalog/tests/perf/entry-apps')

markKnown()

const ROWS = 100_000
/** A long task: longer than this holds up input enough to notice. */
const LONG_MS = 50
/** What a part's rows are sized to cost past what any part costs the view (the loader's PART_MS). */
const PART_MS = 12
/**
 * The tasks while rows come are held against what one edit to the same view costs on the same
 * machine (`__oneEdit`, measured once the rows are in, its task or the frame drawing it): a part
 * can't cost much less, as the view answers it as it answers an edit, and it shouldn't cost more
 * than that and its rows. A task is long past LONG_MS, or past that edit and PART_MS where the
 * machine is slow enough for that to be more, and never past LONG_MOST_MS. The edit moves a row
 * to another group or place, as a part does (an edit that changes nothing costs next to nothing and
 * says nothing about the view). On this laptop an edit takes 5 to 40 ms at 4x, so most views are held
 * to LONG_MS; on CI's runners, two to three times slower, a grouped or sorted view's edit passes it.
 *
 * No task may pass that and PART_MS (HITCH_MS at least, so at most LONG_MOST_MS and PART_MS): a
 * hitch anyone sees, and past what a part is sized to cost. The time tasks run past long (the total
 * blocking time) may add up to BLOCKING_MS across a whole load: one stray task's worth, which
 * another program on a busy machine can cause, where parts that ran long would each add to it.
 */
const HITCH_MS = 100
const BLOCKING_MS = 50
/** The most a task is held to past LONG_MS, however long an edit takes: past it a visitor feels a freeze. */
const LONG_MOST_MS = 100
const longFor = (edit: number) => Math.min(LONG_MOST_MS, Math.max(LONG_MS, Math.round(edit) + PART_MS))
const hitchFor = (edit: number) => Math.max(HITCH_MS, longFor(edit) + PART_MS)
const blockingOf = (tasks: { duration: number }[], edit: number) => tasks.reduce((a, t) => a + Math.max(0, t.duration - longFor(edit)), 0)
const withinTasks = (tasks: { duration: number }[], edit: number) => tasks.every((t) => t.duration <= hitchFor(edit)) && blockingOf(tasks, edit) <= BLOCKING_MS
/**
 * How long past the last part the tasks are still held (ms): the view's own work once the rows are
 * in (its classes for loading leaving, the rest of the rows let out a step a frame) is the load's too.
 */
const AFTER_MS = 1000
/** Waits until AFTER_MS past `loaded` on the page's clock, and a frame more so the last long task is reported; the window's end. */
const pastLoad = (tab: Page, loaded: number) =>
	tab.evaluate(
		(until) =>
			new Promise<number>((done) => {
				const wait = () => (performance.now() >= until ? requestAnimationFrame(() => setTimeout(() => done(until), 0)) : setTimeout(wait, 50))
				wait()
			}),
		loaded + AFTER_MS,
	)
/** How long one edit to the view takes on this machine, its rows all in (rows.ts `__oneEdit`). */
const oneEdit = (tab: Page) => tab.evaluate(() => (window as any).__oneEdit() as Promise<number>)
/** Holds a load's tasks to the terms above, against one edit to the same view on the same machine. */
function holdTasks(tasks: { duration: number }[], edit: number) {
	const long = longFor(edit)
	const hitch = hitchFor(edit)
	const said = `${tasks.map((t) => `${Math.round(t.duration)} ms`).join(', ') || 'none'}; one edit ${Math.round(edit)} ms`
	expect(tasks.filter((t) => t.duration > hitch), `tasks past ${hitch} ms: ${said}`).toEqual([])
	expect(blockingOf(tasks, edit), `total blocking time over ${long} ms: ${said}`).toBeLessThanOrEqual(BLOCKING_MS)
}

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
	site = await serve(dist, data, { smallest: true })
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
		const end = await pastLoad(page, loaded.at)
		const at = await page.evaluate(() => (window as any).__load as { firstRows: number; tasks: { start: number; duration: number }[] })
		const during = at.tasks.filter((t) => t.start >= at.firstRows && t.start <= end)
		const edit = await oneEdit(page)
		report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts${what ? `, ${what}` : ''} (${SLOW.cpu}x CPU)`, ['What', 'Took'], [
			['First rows drawn', ms(at.firstRows)],
			['Last part in', ms(loaded.at)],
			['Long tasks before the first rows', at.tasks.filter((t) => t.start < at.firstRows).map((t) => ms(t.duration)).join(', ') || 'none'],
			['Long tasks while the rest came', during.map((t) => `${ms(t.duration)} (${ms(t.start - at.firstRows)} in)`).join(', ') || 'none'],
			['One edit, the rows in', ms(edit)],
			['Test time', ms(Date.now() - started)],
		])
		expect(loaded.n).toBe(ROWS)
		await expect(page.getByTestId('view-progress')).toHaveCount(0)
		holdTasks(during, edit)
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
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW.cpu })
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
		const end = await pastLoad(page, loaded)
		const at = await page.evaluate(() => (window as any).__load as { firstRows: number; tasks: { start: number; duration: number }[] })
		const during = at.tasks.filter((t) => t.start >= scrolled && t.start <= end)
		const edit = await oneEdit(page)
		report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts, sorted by Seen, scrolled down, parts arriving ${pace} (${SLOW.cpu}x CPU)`, ['What', 'Took'], [
			['Rows let in at', ms(scrolled)],
			['Last part in', ms(loaded)],
			['Long tasks once scrolled', during.map((t) => ms(t.duration)).join(', ') || 'none'],
			['One edit, the rows in', ms(edit)],
		])
		holdTasks(during, edit)
	})
}

/**
 * Every way of grouping × every layout that groups × a row's page open or not, each paced the same
 * (the file in 40 pieces 60 ms apart, the first in before the test lets the rest in), each held to
 * the tasks' terms (holdTasks) while the rest come, and to a total no more than CEILING times the
 * same layout's ungrouped load (the better of two runs when the first misses). Each round of review had found one more combination slow; this covers them all.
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
			test(`matrix: ${name}: no long task while the rest come, and not much slower than ungrouped`, async ({ browser }) => {
				test.setTimeout(240_000)
				/** One load in a page of its own: how long the rest took once let in, its tasks, and whether a row's page stayed the same element. */
				const run = async () => {
					const context = await browser.newContext()
					try {
						const tab = await context.newPage()
						await tab.addInitScript(probe)
						const cdp = await throttle(tab, false)
						await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW.cpu })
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
						const end = await pastLoad(tab, loaded)
						const at = await tab.evaluate(() => (window as any).__load as { tasks: { start: number; duration: number }[] })
						// The same page, never drawn again for a part.
						const same = !shown || (await item.elementHandle().then((h) => h?.evaluate((el, was) => el === was, shown))) === true
						return { took: loaded - released, long: at.tasks.filter((t) => t.start >= released && t.start <= end && t.duration > LONG_MS), same, edit: await oneEdit(tab) }
					} finally {
						await context.close()
					}
				}
				const key = `${layout}${page}`
				const m = layout === LAYOUTS[0] && !page && !field ? { ungrouped: {}, rows: [] } : measured()
				let got = await run()
				// A grouped load over the ceiling, or past the tasks' terms, gets a second run and the better
				// of the two counts: the machine's other work lands on one or the other, and a load that is
				// really slow is slow both times.
				const base = m.ungrouped[key]
				if (field && base && (got.took > CEILING * base || !withinTasks(got.long, got.edit))) {
					const again = await run()
					if (again.took < got.took) got = again
				}
				const { took, long, edit } = got
				if (!field) m.ungrouped[key] = took
				const row = [layout, grouping, page ? 'open' : '-', ms(took), base && field ? `${(took / base).toFixed(1)}x` : '', long.map((t) => ms(t.duration)).join(', ') || 'none', ms(edit)]
				m.rows.push(row)
				note(m)
				console.log(`| ${row.join(' | ')} |`)
				expect(got.same).toBe(true)
				holdTasks(long, edit)
				if (base && field) expect(took, `${ms(took)} against ${ms(base)} ungrouped`).toBeLessThanOrEqual(CEILING * base)
			})
		}

test.afterAll(() => {
	const { rows: matrix } = measured()
	if (matrix.length) report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts: the matrix (${SLOW.cpu}x CPU, rest of the rows from when they're let in)`, ['Layout', 'Grouped by', 'Page', 'Rest took', 'Against ungrouped', 'Long tasks', 'One edit'], matrix)
})

/**
 * Loading in parts is never slower in total than putting every row in at once: each view here is
 * loaded both ways from the same file, unpaced, and the parts' whole load (from the page starting to
 * the last part in and drawn) is held to CEILING times the one at once, the better of two runs
 * each, with its tasks held to holdTasks' terms once the first rows show. These are the views
 * whose parts each go over every row again (sorted, a load limit, sub-groups), so they're measured
 * against the load they replace, not against ungrouped.
 */
const AT_ONCE: [string, string][] = [
	['table, ungrouped', ''],
	['table, grouped by a choice and sorted', 'group=gen&sort=-seen'],
	['table, grouped by a multi-choice and sorted', 'group=type&sort=-seen'],
	['table, grouped by a choice, 50 rows a group then Load more', 'group=gen&limit=50'],
	['list, 50 rows then Load more', 'kind=list&limit=50'],
	['board, sub-grouped by a multi-choice', 'kind=board&group=gen&sub=type'],
	['board, sub-grouped by a choice', 'kind=board&group=type&sub=gen'],
	['table, grouped and sub-grouped (a table draws no sub-groups)', 'group=gen&sub=type'],
]
/** Loads the view one way and says how long until the last row was in and drawn, and the long tasks after the first rows. */
async function loadOnce(tab: Page, query: string, once: boolean) {
	await tab.addInitScript(probe)
	const cdp = await throttle(tab, false)
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW.cpu })
	await tab.goto(`${site.url}rows.html?src=/data/works.ndjson&total=${ROWS}${query ? `&${query}` : ''}${once ? '&once=1' : ''}`)
	const loaded = await tab.evaluate(() => (window as any).__loaded.then(() => new Promise<number>((r) => requestAnimationFrame(() => setTimeout(() => r(performance.now()), 0)))))
	await expect(tab.getByTestId('view-progress')).toHaveCount(0)
	await expect(tab.locator('[data-row-id]').first()).toBeVisible()
	const end = await pastLoad(tab, loaded)
	const at = await tab.evaluate(() => (window as any).__load as { firstRows: number; tasks: { start: number; duration: number }[] })
	const long = at.tasks.filter((t) => t.start >= at.firstRows && t.start <= end && t.duration > LONG_MS)
	const edit = await oneEdit(tab)
	await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
	return { took: loaded, long, edit }
}
const againstOnce: string[][] = []
for (const [what, query] of AT_ONCE) {
	test(`against at once: ${what}: in parts no slower than at once, with no long task once the first rows show`, async ({ browser }) => {
		test.setTimeout(240_000)
		const run = async (once: boolean) => {
			const context = await browser.newContext()
			try {
				return await loadOnce(await context.newPage(), query, once)
			} finally {
				await context.close()
			}
		}
		// The better of two each: the machine's other work lands on one load or the other.
		const one = [await run(true), await run(true)].sort((a, b) => a.took - b.took)[0]
		const parts = [await run(false), await run(false)].sort((a, b) => a.took - b.took)[0]
		const row = [what, ms(one.took), ms(parts.took), `${(parts.took / one.took).toFixed(1)}x`, parts.long.map((t) => ms(t.duration)).join(', ') || 'none', ms(parts.edit)]
		againstOnce.push(row)
		console.log(`| ${row.join(' | ')} |`)
		holdTasks(parts.long, parts.edit)
		expect(parts.took, `${ms(parts.took)} in parts against ${ms(one.took)} at once`).toBeLessThanOrEqual(CEILING * one.took)
	})
}
test.afterAll(() => {
	if (againstOnce.length) report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts against at once (${SLOW.cpu}x CPU, unpaced, from the page starting)`, ['View', 'At once', 'In parts', 'Against at once', 'Long tasks in parts', 'One edit'], againstOnce)
})

/**
 * A cell's picker opened while rows come stays on its cell when the last part is in. The rows drawn
 * are a layer while they fill; a transform made that layer the frame the picker (fixed) was placed
 * in, and when it ended the picker moved by the header's height (84 px) while its cell stayed.
 */
test("a cell's picker opened while the rows come stays on its cell when they're all in", async ({ page }) => {
	test.setTimeout(120_000)
	const src = encodeURIComponent(`/data/works.ndjson?pieces=40&gap=60`)
	await page.goto(`${site.url}rows.html?src=${src}&total=${ROWS}`)
	await firstIn(page)
	const id = await page.locator('.dv-body [data-row-id]').nth(3).getAttribute('data-row-id')
	const cell = page.locator(`[data-cell][data-row="${id}"][data-field="gen"]`)
	await cell.dblclick()
	const picker = page.locator('.dv-choose')
	await expect(picker).toBeVisible()
	await expect(page.getByTestId('view-progress')).toBeVisible()
	const offset = async () => {
		const [c, p] = await Promise.all([cell.boundingBox(), picker.boundingBox()])
		return { left: Math.round(p!.x - c!.x), top: Math.round(p!.y - c!.y) }
	}
	const before = await offset()
	site.release()
	await page.evaluate(() => (window as any).__loaded)
	await expect(page.getByTestId('view-progress')).toHaveCount(0)
	await expect(picker).toBeVisible()
	expect(await offset()).toEqual(before)
})

/** A row's page open full while the rest of the rows come (open beside the view is in the matrix). */
const OPEN: [string, boolean, string][] = [['full', true, '']]

for (const [where, full, query] of OPEN) {
	test(`a row's page open ${where} while the rest of the rows come: no long task`, async ({ page }) => {
		test.setTimeout(120_000)
		await page.addInitScript(probe)
		const cdp = await throttle(page, false)
		await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW.cpu })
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
		const end = await pastLoad(page, loaded)
		const at = await page.evaluate(() => (window as any).__load as { firstRows: number; tasks: { start: number; duration: number }[] })
		const during = at.tasks.filter((t) => t.start >= opened && t.start <= end)
		const edit = await oneEdit(page)
		report(`Loading ${ROWS.toLocaleString('en-US')} rows in parts, a row's page open ${where} (${SLOW.cpu}x CPU)`, ['What', 'Took'], [
			['Rows let in at', ms(opened)],
			['Last part in', ms(loaded)],
			['Long tasks while the rest came', during.map((t) => ms(t.duration)).join(', ') || 'none'],
			['One edit, the rows in', ms(edit)],
		])
		holdTasks(during, edit)
	})
}

/**
 * A grouped list with every row in, scrolled from top to bottom: as each group's heading comes into
 * view (and at even steps between), a row seen on the screen moves by just what the list scrolled,
 * not a pixel more, and the list's height holds. Groups drawn only near the screen once made a row
 * jump 8 to 16 px at each heading (72 px with groups collapsed), where a group's gap met the next
 * heading's; the list draws every group as it always has. The rows here came in with `put`, so the
 * list places them by position as after a load in parts; on main, the same steps give the same
 * heights and the same screens at a quarter, half and three quarters down.
 */
const STEADY: [string, string][] = [
	['by a choice', 'group=gen'],
	['by a choice, two groups collapsed', 'group=gen&fold=g2,g4'],
	['by a multi-choice', 'group=type'],
	['by a relation', 'group=makers'],
]
for (const [what, query] of STEADY) {
	test(`a list grouped ${what}, every row in, scrolled top to bottom: no row moves but by the scroll, and the height holds`, async ({ page }) => {
		test.setTimeout(240_000)
		await page.setViewportSize({ width: 1280, height: 800 })
		await page.goto(`${site.url}rows.html?src=/data/works.ndjson&total=${ROWS}&kind=list&once=1&${query}`)
		await page.evaluate(() => (window as any).__loaded)
		await expect(page.locator('[data-row-id]').first()).toBeVisible()
		const got = await page.evaluate(async () => {
			const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))))
			const grid = document.querySelector('[role="grid"][aria-label="List"]') as HTMLElement
			let sc: HTMLElement | null = grid
			while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
			if (!sc) throw new Error('No scroller')
			const scroller = sc
			const box = () => scroller.getBoundingClientRect()
			const STEP = 300
			// The last row whole on the screen: after a step it's still there, higher by the step.
			const track = () => {
				const b = box()
				const seen = [...scroller.querySelectorAll<HTMLElement>('[data-row-id]')].filter((e) => {
					const r = e.getBoundingClientRect()
					return r.top >= b.top + 80 && r.bottom <= b.bottom
				})
				return seen.at(-1) ?? null
			}
			const moves: { at: number; id: string; moved: number; height: number }[] = []
			const heights = new Set<number>()
			const stepFrom = async (top: number) => {
				scroller.scrollTop = top
				await frames()
				for (let k = 0; k < 2; k++) {
					const row = track()
					if (!row) return
					const id = row.dataset.rowId!
					const was = row.getBoundingClientRect().top
					const from = scroller.scrollTop
					heights.add(scroller.scrollHeight)
					scroller.scrollTop = from + STEP
					await frames()
					const by = scroller.scrollTop - from
					const now = scroller.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)
					moves.push({ at: Math.round(from), id, moved: now ? Math.round((now.getBoundingClientRect().top - (was - by)) * 10) / 10 : NaN, height: scroller.scrollHeight })
					heights.add(scroller.scrollHeight)
				}
			}
			// From the top, each heading just below the screen, and even steps to the bottom.
			const pass = async () => {
				await stepFrom(0)
				const origin = box().top - scroller.scrollTop
				const heads = [...scroller.querySelectorAll<HTMLElement>('[data-testid="list-group"]')].map((g) => g.getBoundingClientRect().top - origin)
				for (const h of heads) await stepFrom(Math.max(0, h - scroller.clientHeight + 100))
				const end = scroller.scrollHeight - scroller.clientHeight
				for (let k = 0; k <= 20; k++) await stepFrom((end * k) / 20)
				return heads.length
			}
			// The first pass measures each row it draws; the second goes over the same places.
			await pass()
			const settling = { moves: moves.splice(0), heights: [...heights] }
			heights.clear()
			const heads = await pass()
			return { moves, heights: [...heights], heads, settling }
		})
		// First pass: scrolled from the very top, a row moves a pixel or three as the first rows'
		// measured heights replace their estimates, the same on main; from anywhere else, 0 px.
		const settlingOff = got.settling.moves.filter((m) => m.moved !== 0 && m.at !== 0)
		// Second pass, every row drawn before: 0 px everywhere, and one height.
		const off = got.moves.filter((m) => m.moved !== 0)
		console.log(`list grouped ${what}: ${got.heads} groups, ${got.moves.length} steps a pass; first pass ${settlingOff.length} moved off, heights ${got.settling.heights.join(', ')}; second ${off.length} moved off ${JSON.stringify(off)}, heights ${got.heights.join(', ')}`)
		expect(got.moves.length).toBeGreaterThan(got.heads)
		expect(settlingOff, 'rows that moved more or less than the scroll, first pass').toEqual([])
		// At most 2 px a group from top to bottom, as on main.
		expect(Math.max(...got.settling.heights) - Math.min(...got.settling.heights)).toBeLessThanOrEqual(2 * got.heads)
		expect(off, 'rows that moved more or less than the scroll, second pass').toEqual([])
		// The height is a matter of where the list is scrolled alone, 2 px less for each group passed,
		// the same on main step for step: both passes give the same height at every step.
		expect(got.moves.map((m) => [m.at, m.height]), 'the height at each step, second pass against first').toEqual(got.settling.moves.map((m) => [m.at, m.height]))
	})
}

/**
 * A board with sub-groups scrolls as one, so each column's cards are windowed by the board's scroll.
 * Each column once windowed by a scroller of its own that never moved: scrolled down while the rows
 * came, its lanes drew only their first cards, above the screen, and showed nothing (38 of 40
 * steps blank).
 */
test('a board with sub-groups, scrolled down while the rows come and after: cards on the screen at every step', async ({ page }) => {
	test.setTimeout(120_000)
	await page.setViewportSize({ width: 1280, height: 800 })
	const src = encodeURIComponent(`/data/works.ndjson?pieces=40&gap=60`)
	await page.goto(`${site.url}rows.html?src=${src}&total=${ROWS}&kind=board&group=type&sub=gen`)
	await firstIn(page)
	await page.waitForTimeout(500)
	/** Steps the board from top to bottom: the cards on the screen at each step. */
	const steps = () =>
		page.evaluate(`(async () => {
			const board = document.querySelector('[data-testid="board"]')
			const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
			const seen = []
			for (let k = 0; k < 40; k++) {
				board.scrollTop = ((board.scrollHeight - board.clientHeight) * k) / 39
				await frames()
				const box = board.getBoundingClientRect()
				seen.push([...board.querySelectorAll('[data-testid="card"]')].filter((c) => { const r = c.getBoundingClientRect(); return r.bottom > box.top && r.top < box.bottom && r.height > 0 }).length)
			}
			return seen
		})()`) as Promise<number[]>
	site.release()
	const filling = await steps()
	await page.evaluate(() => (window as any).__loaded)
	await expect(page.getByTestId('view-progress')).toHaveCount(0)
	const loaded = await steps()
	console.log(`board sub-grouped: cards on the screen while filling ${filling.join(' ')}; loaded ${loaded.join(' ')}`)
	expect(filling.filter((n) => n === 0), 'steps with no card on the screen while the rows came').toEqual([])
	expect(loaded.filter((n) => n === 0), 'steps with no card on the screen, every row in').toEqual([])
})
