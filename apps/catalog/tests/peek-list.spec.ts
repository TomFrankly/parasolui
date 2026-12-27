// A table's side peek list (ViewConfig.sidePeek, Show as list): opening a row draws the view as a
// list in the table's place, at once and readable by a screen reader, and closing it gives the
// table back where it was.
import { expect, test, type Page } from '@playwright/test'
import { framesUntilSettled } from './views-helpers'

const TABLE = '[data-testid="table"]'
/** How many times slower the CPU runs for the focus hand-off's slowed cases. */
const CPU_SLOWED = 4
const scroller = (page: Page) => page.locator(`${TABLE} .dv-scroll`)

/** The catalog's All features table, on fresh sample data. */
async function features(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await expect(page.locator(`${TABLE} [data-row-id]`).first()).toBeVisible()
}

/** The paged source example: 20,000 rows the page never holds whole, fetched as they're shown. */
async function paged(page: Page) {
	await page.goto('/#/solo/part:pagedsource')
	await expect(page.locator(`${TABLE} [data-row-id]:not([data-testid="pending-row"])`).first()).toBeVisible()
}

/** 20,000 in-memory rows whose names wrap onto one to three lines, so the rows' heights differ. */
async function wrapped(page: Page) {
	await page.goto('/#/perf?rows=20000&kind=table&wrap=1&peek=list')
	await expect(page.locator(`${TABLE} [data-row-id]`).first()).toBeVisible()
}

/** Where a row and the table's scroller are: the row's top on the screen, and the scroll offsets. */
const placeOf = (page: Page, id: string) =>
	page.evaluate(
		([table, id]) => {
			const sc = document.querySelector(`${table} .dv-scroll`)!
			const row = document.querySelector(`${table} [data-row-id="${CSS.escape(id)}"]`)
			return { y: row ? Math.round(row.getBoundingClientRect().top) : null, top: Math.round(sc.scrollTop), left: Math.round(sc.scrollLeft) }
		},
		[TABLE, id] as const,
	)

/** Scrolls the table to `top`, opens a row in the side peek, closes it, and gives where that row was before and after. */
async function openAndClose(page: Page, top: number) {
	await scroller(page).evaluate((el, top) => (el.scrollTop = top), top)
	const box = (await scroller(page).boundingBox())!
	// A row a quarter of the way down: off the middle, where centering it would hide a jump.
	const [x, y] = [box.x + box.width / 2, box.y + box.height / 4]
	const middle = () => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-row-id]:not([data-testid="pending-row"])')?.getAttribute('data-row-id') ?? '', [x, y])
	// The rows a scroll brings in (and, from a paged source, their values) arrive first.
	await expect.poll(middle).not.toBe('')
	await expect(page.locator(`${TABLE} [data-testid="pending-row"]`)).toHaveCount(0)
	const id = await middle()
	const title = page.locator(`${TABLE} [data-cell][data-row="${id}"]:has([data-testid="open-row"])`)
	const before = await placeOf(page, id)
	await title.hover()
	await title.getByTestId('open-row').click()
	await expect(page.getByTestId('list')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('list')).toHaveCount(0)
	await expect.poll(() => placeOf(page, id)).toEqual(before)
}

test.describe('closing the side peek gives the table back where it was', () => {
	test('in-memory, near the top', async ({ page }) => {
		await features(page)
		await openAndClose(page, 0)
	})
	test('in-memory, scrolled down', async ({ page }) => {
		await features(page)
		await openAndClose(page, 300)
	})
	test('in-memory, rows of mixed heights, deep', async ({ page }) => {
		await wrapped(page)
		await openAndClose(page, 600_000)
	})
	test('server-paged, near the top', async ({ page }) => {
		await paged(page)
		await openAndClose(page, 0)
	})
	test('server-paged, deep', async ({ page }) => {
		await paged(page)
		await openAndClose(page, 300_000)
	})
})

test('the list shows its rows at once: none fades in as it takes the table’s place', async ({ page }) => {
	await features(page)
	await page.locator(`${TABLE} [data-cell][data-row="f3"]`).first().click()
	await page.keyboard.press('Escape')
	const frames = await framesUntilSettled(page, '[data-testid="list"] [data-testid="list-item"]', () => page.keyboard.press('ControlOrMeta+Enter'))
	const drawn = frames.filter((f) => f.after && f.box)
	expect(drawn.length).toBeGreaterThan(0)
	expect(drawn.filter((f) => f.opacity < 1)).toEqual([])
})

test('the arrows in the list say which row they reach (aria-activedescendant), as the table does', async ({ page }) => {
	await features(page)
	await page.locator(`${TABLE} [data-cell][data-row="f3"]`).first().click()
	await page.keyboard.press('Escape')
	await page.keyboard.press('ControlOrMeta+Enter')
	const list = page.getByTestId('list')
	await list.focus()
	for (const id of ['f4', 'f5']) {
		await page.keyboard.press('ArrowDown')
		const active = await list.getAttribute('aria-activedescendant')
		expect(active).toBeTruthy()
		const row = page.locator(`[id="${active}"]`)
		await expect(row).toHaveAttribute('data-row-id', id)
		await expect(row).toHaveAttribute('aria-selected', 'true')
	}
})

test.describe('the keys stay in the view as the list takes the table’s place', () => {
	// Slowed 4×, too, so the list's code and the side peek's page can arrive in either order.
	for (const [how, slowed] of [['⌘↵', 1], ['the Open button', 1], ['⌘↵', CPU_SLOWED], ['the Open button', CPU_SLOWED]] as const) {
		test(`opened with ${how}${slowed > 1 ? `, CPU ${slowed}× slower` : ''}, ↓ steps the open row`, async ({ page }) => {
			await features(page)
			// Slowed once the page is up: the open is what races, and a slowed first load outlasts the waits.
			if (slowed > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slowed })
			const title = page.locator(`${TABLE} [data-cell][data-row="f3"]:has([data-testid="open-row"])`)
			if (how === '⌘↵') {
				await title.click()
				await page.keyboard.press('Escape')
				await page.keyboard.press('ControlOrMeta+Enter')
			} else {
				await title.hover()
				await title.getByTestId('open-row').click()
			}
			const list = page.getByTestId('list')
			await expect(list).toBeFocused()
			const order = await list.getByTestId('list-item').evaluateAll((items) => items.map((el) => el.getAttribute('data-row-id')))
			const from = order.indexOf('f3')
			await page.keyboard.press('ArrowDown')
			await page.keyboard.press('ArrowDown')
			await expect(list.locator('[data-testid="list-item"][aria-selected="true"]')).toHaveAttribute('data-row-id', order[from + 2]!)
			await expect(list).toBeFocused()
		})
	}
})

test('a click on a list row names it to a screen reader (aria-activedescendant)', async ({ page }) => {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText('Feature list', { exact: true }).first().click()
	const list = page.getByTestId('list')
	const row = list.getByTestId('list-item').nth(2)
	await row.click()
	const id = await row.getAttribute('id')
	expect(id).toBeTruthy()
	await expect(list).toHaveAttribute('aria-activedescendant', id!)
})
