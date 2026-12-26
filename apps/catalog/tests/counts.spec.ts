/**
 * Count budgets for lists and layout work: exact counts per interaction, not timings, so
 * they don't depend on the machine and gate the normal suite. Each interaction runs at every size
 * in PERF_SIZES (default 10 and 500; PERF_SIZES=10,500,2000 measures more) against the same
 * budget (perf/budgets.ts), so work that grows with the item count fails at 500.
 *
 * The counters (perf/counters.ts) wrap the DOM's prototypes before the fixture loads (#/perf,
 * Perf.svelte), so the shipped code has no instrumentation. PERF_REPORT=1 prints every count.
 * counts-known.json lists budgets we know are over, from the size `from` up, with a reason and a
 * task: one not on it fails, and so does a listed one that is now within budget.
 */
import { expect, test, type CDPSession, type Locator, type Page } from '@playwright/test'
import { markKnown } from './known'
import { BUDGETS } from './perf/budgets'
import { COUNT_KEYS, installCounters, type Counts } from './perf/counters'
import known from './counts-known.json' with { type: 'json' }

test.skip(({ browserName }) => browserName !== 'chromium', 'restyled elements come from a Chromium trace')
// Never with Playwright's trace on (CI keeps one of each first attempt): its DOM snapshots read
// every element's scroll position through the counted prototypes, thousands of `sizes` a test.
test.use({ trace: 'off' })

const SIZES = (process.env.PERF_SIZES ?? '10,500').split(',').map(Number)
const BASE = `http://localhost:${process.env.PORT || 5330}`

type Known = { budget: string; count: keyof Counts; from: number; reason: string; task: string }

/** Two frames and a beat, on the page's own clock (not counted), so the work and its observers are done. */
const settle = (page: Page) =>
	page.evaluate(() => {
		const frame = (window as unknown as { __counts: { frame: typeof requestAnimationFrame } }).__counts.frame
		return new Promise((r) => frame(() => frame(() => setTimeout(r, 50))))
	})

/**
 * A view's code loaded once it has drawn (its menus, panels and pages, views' whenIdle) is in, and
 * the page fetches nothing more: on a slow machine it lands after the settles below, and would be
 * counted as the interaction redrawing every row (about 115 nodes).
 */
async function viewCodeIn(page: Page) {
	if (!(await page.locator('.dv-view').count())) return
	await page.waitForFunction(() => performance.getEntriesByName('parasol:menus').length > 0, null, { timeout: 20_000 })
	let last = -1
	await expect
		.poll(
			async () => {
				const now = await page.evaluate(() => performance.getEntriesByType('resource').length)
				const still = now === last
				last = now
				return still
			},
			{ intervals: [300], timeout: 20_000 },
		)
		.toBe(true)
}

/**
 * Elements restyled while `act` runs: the elementCount of every style recalc (UpdateLayoutTree) in
 * a Chromium trace. Exact for a given run, like the page's own counts.
 */
async function restyled(cdp: CDPSession, act: () => Promise<unknown>): Promise<number> {
	let n = 0
	const collect = (e: { value: { name: string; args?: { elementCount?: number } }[] }) => {
		for (const ev of e.value) if (ev.name === 'UpdateLayoutTree') n += ev.args?.elementCount ?? 0
	}
	cdp.on('Tracing.dataCollected', collect)
	const complete = new Promise((r) => cdp.once('Tracing.tracingComplete', r))
	await cdp.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReportEvents' })
	await act()
	await cdp.send('Tracing.end')
	await complete
	cdp.off('Tracing.dataCollected', collect)
	return n
}

async function counted(page: Page, act: () => Promise<unknown>): Promise<Counts> {
	// Fonts in and the first layouts done, so their late measuring isn't counted against the interaction.
	await page.evaluate(() => document.fonts.ready)
	await viewCodeIn(page)
	for (let i = 0; i < 4; i++) await settle(page)
	const cdp = await page.context().newCDPSession(page)
	await page.evaluate(() => (window as unknown as { __counts: { reset(): void } }).__counts.reset())
	const styles = await restyled(cdp, async () => {
		await act()
		await settle(page)
		await settle(page)
	})
	const counts = await page.evaluate(() => (window as unknown as { __counts: { read(): Counts } }).__counts.read())
	await cdp.detach()
	return { ...counts, restyled: styles }
}

async function open(page: Page, fixture: string, rows: number) {
	// A fresh page per test: Perf.svelte reads its query once, on load.
	await page.goto(`/#/perf?rows=${rows}&${fixture}`)
	await expect(page.getByTestId('perf')).toHaveAttribute('data-rows', String(rows))
}

/** A list or table's first row, clicked so the keys go to it. */
async function focusFirst(page: Page, role: 'listbox' | 'grid') {
	await page.getByRole(role).getByText('Work 1', { exact: true }).click()
}

const press = (page: Page, key: string, n = 1) => async () => {
	for (let i = 0; i < n; i++) await page.keyboard.press(key)
}
const source = (page: Page, op: string) => () => page.evaluate((op) => new Function('s', op)((window as unknown as { __perf: { source: unknown } }).__perf.source), op)

const moveAndUndo = (page: Page) => async () => {
	await source(page, `s.moveRows(['p2'], 5)`)()
	await settle(page)
	await source(page, `s.undo()`)()
}

/** The view's scroller, found before counting so finding it isn't counted. */
async function markScroller(page: Page) {
	await expect(page.locator('[data-row-id]').first()).toBeVisible({ timeout: 15_000 })
	await page.evaluate(() => {
		let el: HTMLElement | null = document.querySelector('[data-row-id]')
		while (el && !(el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement
		;(window as unknown as { __scroller: HTMLElement | null }).__scroller = el
	})
}
const scrollSteps = (page: Page) => async () => {
	for (let i = 0; i < 4; i++) {
		await page.evaluate(() => {
			const el = (window as unknown as { __scroller: HTMLElement | null }).__scroller
			if (el) el.scrollTop += 600
		})
		await settle(page)
	}
}

/** Rows the pointer passes over in `view-table-hover`. */
const HOVERED_ROWS = 10

/** Each budget's interaction: sets the fixture up, then returns the counted part. */
const RUN: Record<string, (page: Page) => Promise<() => Promise<unknown>>> = {
	'listpane-arrows': async (page) => (await focusFirst(page, 'listbox'), press(page, 'ArrowDown', 5)),
	'listpane-end': async (page) => {
		await focusFirst(page, 'listbox')
		return async () => {
			await page.keyboard.press('End')
			await settle(page)
			await page.keyboard.press('Home')
		}
	},
	'datatable-arrows': async (page) => (await focusFirst(page, 'grid'), press(page, 'ArrowDown', 5)),
	'datatable-sort': async (page) => () => page.getByRole('columnheader', { name: 'Height' }).click(),
	'view-table-edit': async (page) => (await markScroller(page), source(page, `s.write([{ row: 'p3', field: 's1', value: 7 }])`)),
	'view-list-edit': async (page) => (await markScroller(page), source(page, `s.write([{ row: 'p3', field: 's1', value: 7 }])`)),
	'view-table-move': async (page) => (await markScroller(page), moveAndUndo(page)),
	'view-list-move': async (page) => (await markScroller(page), moveAndUndo(page)),
	'view-table-hover': async (page) => {
		await markScroller(page)
		const cells = page.locator('[data-cell][data-field="no"]')
		const points: { x: number; y: number }[] = []
		const center = async (cell: Locator) => {
			const box = (await cell.boundingBox())!
			return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
		}
		for (let i = 0; i < HOVERED_ROWS; i++) points.push(await center(cells.nth(i)))
		// A cell in another column hovered first, so the copy button's code is in and a button is up before counting.
		const first = await center(page.locator('[data-cell][data-field="s0"]').first())
		await page.mouse.move(first.x, first.y)
		await settle(page)
		return async () => {
			for (const { x, y } of points) {
				await page.mouse.move(x, y)
				await settle(page)
			}
		}
	},
	'view-table-scroll': async (page) => (await markScroller(page), scrollSteps(page)),
	'view-list-scroll': async (page) => (await markScroller(page), scrollSteps(page)),
	'list-fade-scroll': async (page) => {
		await page.evaluate(() => ((window as unknown as { __scroller: Element | null }).__scroller = document.querySelector('[role="listbox"]')))
		return scrollSteps(page)
	},
	'focus-glide': async (page) => {
		// A click, then the keys: the ring glides only after a key (pointer intent, rule 21).
		await page.getByRole('button', { name: 'Back' }).click()
		return press(page, 'Tab', 3)
	},
	'menu-open': async (page) => async () => {
		await page.getByRole('button', { name: 'Options' }).click()
		await expect(page.getByRole('menu')).toBeVisible()
	},
	'segmented-switch': async (page) => async () => {
		await page.getByRole('radio', { name: 'Table' }).click()
		await settle(page)
		await page.getByRole('radio', { name: 'Board' }).click()
	},
	'dockpane-drag': async (page) => {
		const box = (await page.getByRole('separator', { name: 'List width' }).boundingBox())!
		const x = box.x + box.width / 2
		const y = box.y + box.height / 2
		return async () => {
			await page.mouse.move(x, y)
			await page.mouse.down()
			for (let i = 1; i <= 5; i++) await page.mouse.move(x + i * 20, y)
			await page.mouse.up()
		}
	},
	'editor-enter': async (page) => {
		const rows = page.locator('.pm-doc > .flat-list-item')
		await expect(rows.first()).toBeVisible({ timeout: 15_000 })
		await rows.nth(Math.floor((await rows.count()) / 2)).click()
		await page.keyboard.press('End')
		return async () => {
			await page.keyboard.press('Enter')
			await settle(page)
			await page.keyboard.press('Backspace')
		}
	},
	'palette-typing': async (page) => {
		await expect(page.getByRole('combobox')).toBeFocused()
		return async () => {
			for (const key of ['M', 'o', 'n', 'Space', '4']) await page.keyboard.press(key)
		}
	},
}

// One at a time: pages of 2,000 rows side by side slow each other, and the counts don't need it.
test.describe.configure({ timeout: 60_000 })

test('every budget has an interaction, and every known overrun a budget', () => {
	expect(Object.keys(RUN).sort()).toEqual(Object.keys(BUDGETS).sort())
	for (const k of known as Known[]) expect(BUDGETS[k.budget], `counts-known.json: ${k.budget}`).toBeTruthy()
})

for (const [name, budget] of Object.entries(BUDGETS)) {
	for (const size of SIZES) {
		test(`${name} at ${size}`, async ({ page }) => {
			await page.addInitScript(installCounters)
			await open(page, budget.fixture, size)
			const counts = await counted(page, await RUN[name](page))
			if (process.env.PERF_REPORT) console.log(`${name.padEnd(20)} ${String(size).padStart(5)}  ${COUNT_KEYS.map((k) => `${k} ${counts[k]}`).join('  ')}`)

			const problems: string[] = []
			for (const key of COUNT_KEYS) {
				const max = budget.max[key]
				if (max === undefined) continue
				const over = counts[key] > max
				const listed = (known as Known[]).find((k) => k.budget === name && k.count === key && size >= k.from)
				if (over && !listed) problems.push(`${key}: ${counts[key]} (budget ${max})`)
				if (!over && listed) problems.push(`${key}: ${counts[key]} is within budget ${max} now; remove it from counts-known.json`)
			}
			const link = `${BASE}/#/${budget.entry.split(':')[0]}/${budget.entry}`
			expect(problems, `${name} at ${size} items: ${budget.what}\n  ${problems.join('\n  ')}\n  ${link}`).toEqual([])
		})
	}
}

markKnown()
