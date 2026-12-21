/**
 * Speed budgets for the data views at size: the views over 1,000 rows (#/perf, Perf.svelte),
 * each interaction timed from the change to the next painted frame. A budget is the slowest that
 * still feels instant; the median of several runs keeps one slow frame from failing it.
 * PERF_REPORT=1 prints every timing.
 */
import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'

const ROWS = Number(process.env.PERF_ROWS ?? 1000)
/** Milliseconds from the change to the frame that shows it. */
const BUDGET = { drop: 100, move: 100, undo: 100, redo: 100, edit: 50, search: 100, scroll: 50, step: 50 }
/** The rows a search is timed over: a big library's, with timestamps sorted newest first. */
const SEARCH_ROWS = 1_000_000
/** The rows ↓ is timed over: a step costs the rows near the screen, not the whole source. */
const STEP_ROWS = 1_000_000
/** A fast wheel flick: this many wheel events of this many px. */
const SCROLL = { ticks: 120, by: 600 }
/** Milliseconds from going to the view to its first row on the screen, and the most elements it may draw (rule 86). */
const LOAD = { ms: 1500, elements: 8000 }

async function open(page: Page, kind = 'table') {
	await page.goto(`/#/perf?rows=${ROWS}&kind=${kind}`)
	await expect(page.locator(`[data-row-id]`).first()).toBeVisible({ timeout: 15_000 })
}

/** Runs `op` in the page n times and returns the median time to the next painted frame. */
async function timed(page: Page, op: string, n = 7): Promise<number> {
	const all = await page.evaluate(
		async ({ op, n }) => {
			const s = (window as any).__perf.source
			const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
			const run = new Function('s', 'i', op)
			const out: number[] = []
			for (let i = 0; i < n; i++) {
				await frame()
				const t = performance.now()
				run(s, i)
				await frame()
				out.push(performance.now() - t)
			}
			return out
		},
		{ op, n },
	)
	const median = [...all].sort((a, b) => a - b)[all.length >> 1]
	if (process.env.PERF_REPORT) console.log(`${op.padEnd(56)} median ${median.toFixed(0)}ms  [${all.map((x) => x.toFixed(0)).join(' ')}]`)
	return median
}

/** Presses ↓ in the focused view n times and returns the median time from each press to the next painted frame. */
async function steps(page: Page, label: string, n = 9): Promise<number> {
	const all = await page.evaluate(async (n) => {
		const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
		const out: number[] = []
		for (let i = 0; i < n; i++) {
			await frame()
			const t = performance.now()
			document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true }))
			await frame()
			out.push(performance.now() - t)
		}
		return out
	}, n)
	const median = [...all].sort((a, b) => a - b)[all.length >> 1]
	if (process.env.PERF_REPORT) console.log(`${label.padEnd(40)} median ${median.toFixed(0)}ms  [${all.map((x) => x.toFixed(0)).join(' ')}]`)
	return median
}

test.describe(`views at ${ROWS} rows`, () => {
	test.describe.configure({ timeout: 60_000 })

	test('one edit, a move, its undo and redo each paint within budget', async ({ page }) => {
		await open(page)
		expect(await timed(page, `s.write([{ row: 'p' + (20 + i), field: 's1', value: i }])`)).toBeLessThan(BUDGET.edit)
		expect(await timed(page, `s.moveRows(['p' + (10 + i)], 600)`)).toBeLessThan(BUDGET.move)
		expect(await timed(page, `s.undo()`)).toBeLessThan(BUDGET.undo)
		expect(await timed(page, `s.redo()`)).toBeLessThan(BUDGET.redo)
	})

	for (const kind of ['table', 'list', 'gallery', 'board']) {
		test(`opens fast and draws only the rows near the screen (${kind})`, async ({ page }) => {
			const t = Date.now()
			await open(page, kind)
			const ms = Date.now() - t
			const elements = await page.evaluate(() => document.querySelectorAll('*').length)
			if (process.env.PERF_REPORT) console.log(`load ${kind}: ${ms}ms, ${elements} elements`)
			expect(elements).toBeLessThan(LOAD.elements)
			expect(ms).toBeLessThan(LOAD.ms)
		})
	}

	for (const kind of ['list', 'gallery', 'board']) {
		test(`a move and its undo paint within budget (${kind})`, async ({ page }) => {
			await open(page, kind)
			expect(await timed(page, `s.moveRows(['p' + (10 + i)], 600)`, 5)).toBeLessThan(BUDGET.move)
			expect(await timed(page, `s.undo()`, 5)).toBeLessThan(BUDGET.undo)
		})
	}

	test('dropping a dragged row paints within budget', async ({ page }) => {
		await open(page)
		const times: number[] = []
		for (let i = 0; i < 5; i++) {
			const id = `p${2 + i}`
			const row = page.locator(`[data-row-id="${id}"]`).first()
			await row.getByTestId('row-pick').hover()
			const g = (await row.getByTestId('grip').boundingBox())!
			await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2)
			await page.mouse.down()
			await page.mouse.move(g.x + 20, g.y + 200, { steps: 6 })
			// Time from the release to the frame where the row shows in its new place.
			await page.evaluate((id) => {
				;(window as any).__dropped = new Promise<number>((done) => {
					addEventListener(
						'pointerup',
						() => {
							const t = performance.now()
							const check = () => {
								const order = [...document.querySelectorAll<HTMLElement>('[data-row-id]')].map((e) => e.dataset.rowId)
								if (order.indexOf(id) > 3) requestAnimationFrame(() => done(performance.now() - t))
								else requestAnimationFrame(check)
							}
							queueMicrotask(check)
						},
						{ once: true, capture: true },
					)
				})
			}, id)
			await page.mouse.up()
			times.push(await page.evaluate(() => (window as any).__dropped))
		}
		const median = [...times].sort((a, b) => a - b)[times.length >> 1]
		if (process.env.PERF_REPORT) console.log(`drop a dragged row  median ${median.toFixed(0)}ms  [${times.map((x) => x.toFixed(0)).join(' ')}]`)
		expect(median).toBeLessThan(BUDGET.drop)
	})
})

test.describe(`a search over ${SEARCH_ROWS.toLocaleString('en-US')} rows`, () => {
	test.describe.configure({ timeout: 90_000 })

	test('each key typed paints within budget', async ({ page }) => {
		await page.goto(`/#/perf?rows=${SEARCH_ROWS}&kind=table&time=1&sort=-seen`)
		await expect(page.locator('[data-row-id]').first()).toBeVisible({ timeout: 60_000 })
		await page.getByRole('button', { name: 'Search this view' }).click()
		const search = page.getByRole('searchbox')
		// Each key from its input to the frame after the one that shows it.
		const times = await search.evaluate(async (input: HTMLInputElement, query) => {
			const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
			const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
			const out: number[] = []
			for (const key of query) {
				await frame()
				const t = performance.now()
				set.call(input, input.value + key)
				input.dispatchEvent(new Event('input', { bubbles: true }))
				await frame()
				out.push(performance.now() - t)
			}
			return out
		}, 'work 12')
		// The first key reads every column once, as opening a view does.
		const keys = times.slice(1)
		const median = [...keys].sort((a, b) => a - b)[keys.length >> 1]
		if (process.env.PERF_REPORT) console.log(`search key by key  median ${median.toFixed(0)}ms  [${times.map((x) => x.toFixed(0)).join(' ')}]`)
		expect(median).toBeLessThan(BUDGET.search)
	})

	test('scrolling fast with a search on paints its frames within budget', async ({ page }) => {
		await page.goto(`/#/perf?rows=${SEARCH_ROWS}&kind=table&time=1&sort=-seen`)
		await expect(page.locator('[data-row-id]').first()).toBeVisible({ timeout: 60_000 })
		await page.getByRole('button', { name: 'Search this view' }).click()
		// Most rows hold a 1, so every row drawn has text marked.
		await page.getByRole('searchbox').fill('1')
		await expect(page.locator('[data-row-id]').first()).toBeVisible()
		const box = (await page.locator('.dv-scroll').boundingBox())!
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		// The time between painted frames while the wheel turns, as a fast flick sends it.
		await page.evaluate(() => {
			const w = window as unknown as { __gaps: number[]; __stop: boolean }
			w.__gaps = []
			w.__stop = false
			let last = performance.now()
			const tick = (t: number) => {
				w.__gaps.push(t - last)
				last = t
				if (!w.__stop) requestAnimationFrame(tick)
			}
			requestAnimationFrame(tick)
		})
		for (let i = 0; i < SCROLL.ticks; i++) await page.mouse.wheel(0, SCROLL.by)
		const gaps = await page.evaluate(() => {
			const w = window as unknown as { __gaps: number[]; __stop: boolean }
			w.__stop = true
			return w.__gaps.slice(1)
		})
		const sorted = [...gaps].sort((a, b) => a - b)
		const median = sorted[sorted.length >> 1]
		if (process.env.PERF_REPORT) console.log(`scroll with a search  median frame ${median.toFixed(0)}ms  p95 ${sorted[Math.floor(sorted.length * 0.95)].toFixed(0)}ms over ${gaps.length} frames`)
		expect(median).toBeLessThan(BUDGET.scroll)
	})
})

test.describe(`stepping with ↓ over ${STEP_ROWS.toLocaleString('en-US')} rows`, () => {
	test.describe.configure({ timeout: 90_000 })

	const go = async (page: Page, kind: string, more = '') => {
		await page.goto(`/#/perf?rows=${STEP_ROWS}&kind=${kind}${more}`)
		await expect(page.locator('[data-row-id]').first()).toBeVisible({ timeout: 60_000 })
	}

	test('each step in a list, its row open, paints within budget', async ({ page }) => {
		await go(page, 'list')
		// A click opens the row; the arrows then move the open row along.
		await page.locator('[data-row-id="p3"]').click()
		await expect(page.getByTestId('list')).toBeFocused()
		expect(await steps(page, 'list, row open')).toBeLessThan(BUDGET.step)
	})

	test('each step in a table, a row selected and then open in its side peek, paints within budget', async ({ page }) => {
		await go(page, 'table', '&peek=list')
		const row = page.locator('[data-row-id="p3"]').first()
		await row.hover()
		await row.getByTestId('row-pick').click()
		expect(await steps(page, 'table, row selected')).toBeLessThan(BUDGET.step)
		// Open in the side peek, this table shows as a list (`peek=list`): the arrows move the open row along it.
		await page.keyboard.press('ControlOrMeta+Enter')
		await expect(page.getByTestId('list')).toBeFocused()
		expect(await steps(page, 'side peek list, row open')).toBeLessThan(BUDGET.step)
	})
})

markKnown()
