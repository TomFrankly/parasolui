// ViewHost: the open row in the address, the side pane's own open state, `/` for search, a source
// that can't add rows, and a phone's stacked page.
import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { pickLayout } from './views-helpers'

async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => {
		localStorage.removeItem('parasol-catalog:views')
		localStorage.removeItem('parasol:dock:dv-item')
	})
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

/** In the row's own padding, over its title: lower down, a value may sit there, and a click on one opens its editor. */
// One click: it opens the row, so a second would land on the page that takes the list's place on a phone.
const openNth = async (page: Page, n: number) => page.getByTestId('list-item').nth(n).click({ position: { x: 300, y: 5 } })

test('the open row is in the address, and Back and Forward close and reopen it', async ({ page }) => {
	await openView(page, 'Feature list')
	await expect(page).toHaveURL(/#\/views\/[^/]+$/)
	const base = page.url()
	await openNth(page, 2)
	const title = page.getByTestId('page-title')
	await expect(title).toHaveValue('Fill handle stretches the selection')
	await expect(page).toHaveURL(/#\/views\/[^/]+\/[^/]+$/)
	const withRow = page.url()

	// Stepping replaces the address: Back still goes to the view, not the row before.
	await page.getByTestId('page-next').click()
	await expect(title).not.toHaveValue('Fill handle stretches the selection')
	const stepped = page.url()
	expect(stepped).not.toBe(withRow)

	// The pane keeps drawing its last row while it eases shut, so "closed" is "off the screen".
	const pane = page.getByTestId('item-page')
	await page.goBack()
	await expect(pane).not.toBeInViewport()
	expect(page.url()).toBe(base)
	await page.goForward()
	await expect(pane).toBeInViewport()
	expect(page.url()).toBe(stepped)

	// A reload, or a link, opens the row the address names.
	await page.reload()
	await expect(pane).toBeInViewport()
	await expect(title).not.toHaveValue('')

	// Closing takes the row out of the address.
	await page.getByTestId('page-close').click()
	await expect(pane).not.toBeInViewport()
	await expect(page).toHaveURL(/#\/views\/[^/]+$/)
})

test('hiding the side pane keeps the row open, and showing it brings the row back', async ({ page }) => {
	await openView(page, 'Feature list')
	await openNth(page, 1)
	const pane = page.getByTestId('item-page')
	await expect(pane).toBeVisible()
	const url = page.url()
	await page.locator('body').click({ position: { x: 5, y: 5 } })
	await page.keyboard.press('ControlOrMeta+Backslash')
	await expect(pane).not.toBeInViewport()
	expect(page.url()).toBe(url)
	await page.keyboard.press('ControlOrMeta+Backslash')
	await expect(pane).toBeInViewport()
	expect(page.url()).toBe(url)
})

test('the list’s scrollbar beside the open page is the scrollbar’s to grab, not the pane’s divider', async ({ page }) => {
	await openView(page, 'Feature list')
	await openNth(page, 2)
	await expect(page.getByTestId('item-page')).toBeInViewport()
	// The list's scroller is the inset one (a 12px gutter in a headed browser; headless draws none).
	await expect(page.locator('.dv-list')).toHaveClass(/parasol-scroll-inset/)
	// What's under the pointer across that gutter, from the divider inwards: the pane's grip
	// takes 1px at most, never the thumb (3–9px in).
	const under = () =>
		page.evaluate(() => {
			const s = document.querySelector('.dv-list') as HTMLElement
			const r = s.getBoundingClientRect()
			return [2, 3, 4, 6, 8, 10, 12].map((dx) => (document.elementFromPoint(r.right - dx, r.top + 200) === s ? 'list' : 'other'))
		})
	await expect.poll(under).toEqual(['list', 'list', 'list', 'list', 'list', 'list', 'list'])
})

// Pictures as a gallery drops from 4 columns to 2. All features as a list, in a smaller window, wraps
// each row's fields onto more lines (82px rows grow to 128px).
for (const [layout, name, width, sel] of [
	['Gallery', 'Pictures', 1440, '.dv-gallery'],
	['List', 'All features', 1000, '.dv-list'],
] as const) {
	test(`opening a ${layout.toLowerCase()} row's page keeps that row where it was as the view narrows (rule 103)`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 })
		await openView(page, name)
		if (layout === 'List') await pickLayout(page, 'List')
		const view = page.locator(sel)
		await view.evaluate((el) => (el.scrollTop = 400))
		// A windowed layout measures the rows it just drew and corrects its scroll; let that finish.
		await page.waitForTimeout(400)
		// A row low on the screen and towards its end, where a reflow moves things most.
		const id = await view.evaluate((el) => {
			const v = el.getBoundingClientRect()
			const rows = [...el.querySelectorAll<HTMLElement>('[data-row-id]')]
			const hit = rows.filter((r) => {
				const b = r.getBoundingClientRect()
				return b.top > v.top + v.height * 0.5 && b.top < v.bottom - 80
			})
			return hit[hit.length - 1].dataset.rowId!
		})
		const row = view.locator(`[data-row-id="${id}"]`)
		const before = (await row.boundingBox())!.y
		await row.dblclick({ position: { x: 20, y: 20 } })
		await expect(page.getByTestId('item-page')).toBeInViewport()
		await page.waitForTimeout(600)
		expect(Math.abs((await row.boundingBox())!.y - before)).toBeLessThan(3)
	})
}

test('/ focuses the view’s search, opening it from the magnifier', async ({ page }) => {
	await openView(page, 'All features')
	await page.locator('body').click({ position: { x: 5, y: 5 } })
	await page.keyboard.press('/')
	await expect(page.getByRole('searchbox', { name: 'Search this view' })).toBeFocused()

	// Empty, Esc closes it back to the magnifier (rule 101); `/` opens it again with the caret in it, narrow too.
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('search-button')).toBeVisible()
	await page.setViewportSize({ width: 375, height: 800 })
	await page.locator('body').click({ position: { x: 5, y: 5 } })
	await page.keyboard.press('/')
	await expect(page.getByRole('searchbox', { name: 'Search this view' })).toBeFocused()
})

test('a source that says addRow: false offers no New row, Add row, Duplicate or Import', async ({ page }) => {
	await page.goto('/#/perf?rows=5&add=0')
	await expect(page.getByTestId('perf')).toBeVisible()
	await expect(page.getByTestId('new-row')).toHaveCount(0)
	await expect(page.getByRole('button', { name: 'Add row' })).toHaveCount(0)
	await page.getByTestId('view-more').click()
	await expect(page.getByTestId('export-csv')).toBeVisible()
	await expect(page.getByTestId('import-csv')).toHaveCount(0)
	await page.keyboard.press('Escape')
	for (const kind of ['List', 'Gallery', 'Board']) {
		await pickLayout(page, kind)
		await expect(page.getByRole('button', { name: /^(New|New row|Add row)$/ })).toHaveCount(0)
	}

	// Empty, it says so rather than offering a first row (rule 91 is for sources that can add).
	await page.goto('/#/perf?rows=0&add=0')
	await page.reload()
	await expect(page.getByText('No rows yet')).toBeVisible()
	await expect(page.getByRole('button', { name: 'Add row' })).toHaveCount(0)
})

test.describe('on a phone', () => {
	// The view is picked in the desktop sidebar, then the window narrows to a phone's.
	// It has narrowed once the sidebar is a button: a click before that lands where a row's values were.
	const phone = async (page: Page) => {
		await page.setViewportSize({ width: 375, height: 760 })
		await expect(page.getByRole('button', { name: 'Open sidebar' })).toBeVisible()
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
	}

	test('the open row is a stacked page with Back, which the browser’s Back closes too', async ({ page }) => {
		await openView(page, 'Feature list')
		await phone(page)
		await openNth(page, 2)
		const pageEl = page.getByTestId('item-page')
		await expect(pageEl).toBeVisible()
		// In place of the view, the full width: no pane beside a squeezed list.
		const box = (await pageEl.boundingBox())!
		expect(box.width).toBeGreaterThan(360)
		await expect(page.locator('[data-parasol-dock]')).toHaveCount(0)
		await expect(page.getByTestId('page-mode')).toHaveCount(0)
		await expect(page.getByRole('button', { name: 'Back' })).toBeVisible()

		await page.goBack()
		await expect(pageEl).toHaveCount(0)
		await expect(page.getByTestId('list-item').first()).toBeVisible()

		await openNth(page, 3)
		await expect(pageEl).toBeVisible()
		await page.getByRole('button', { name: 'Back' }).click()
		await expect(pageEl).toHaveCount(0)
		await expect(page).toHaveURL(/#\/views\/[^/]+$/)
	})

	test('one bar: the sidebar button is the view toolbar’s first control, and it opens the drawer', async ({ page }) => {
		await openView(page, 'All features')
		await phone(page)
		const toolbar = page.getByTestId('view-host').locator('.dv-toolbar')
		const menu = toolbar.getByRole('button', { name: 'Open sidebar' })
		await expect(menu).toBeVisible()
		// No header stacked over the view's toolbar.
		await expect(page.getByRole('button', { name: 'Open sidebar' })).toHaveCount(1)
		const bar = (await toolbar.boundingBox())!
		const btn = (await menu.boundingBox())!
		// It opens the bar: it starts within the bar's own padding.
		const pad = await toolbar.evaluate((el) => parseFloat(getComputedStyle(el).paddingInlineStart))
		expect(btn.x - bar.x).toBeLessThanOrEqual(pad + 1)
		await menu.click()
		await expect(page.getByRole('dialog')).toBeVisible()
		// Wider than a phone, it goes.
		await page.setViewportSize({ width: 1200, height: 800 })
		await expect(toolbar.getByRole('button', { name: 'Open sidebar' })).toHaveCount(0)
	})

	test('the table shows more than one column', async ({ page }) => {
		await openView(page, 'All features')
		await phone(page)
		const heads = page.locator('[data-col-head]')
		await expect(heads.first()).toBeVisible()
		const view = page.getByTestId('view-host')
		const right = (await view.boundingBox())!.x + (await view.boundingBox())!.width
		let shown = 0
		for (const h of await heads.all()) {
			const b = await h.boundingBox()
			// Wholly on the screen, at least 60px of it.
			if (b && b.x + Math.min(b.width, 60) <= right && b.width >= 60) shown++
		}
		expect(shown).toBeGreaterThan(1)
	})
})

test("rule 103's example: the Do gallery holds the opened card, by click and by ↵; the Don't one lets it slide", async ({ page }) => {
	await page.goto('/#/solo/rule:103')
	for (const side of ['dont', 'ok'] as const) {
		const g = page.getByTestId(`rule103-${side}`)
		await g.evaluate((el) => (el.scrollTop = el.scrollHeight))
		const card = g.locator('[data-row-id]').nth(-2)
		const y0 = (await card.boundingBox())!.y
		await card.click()
		await expect(card).toHaveAttribute('aria-pressed', 'true')
		await page.waitForTimeout(300)
		const moved = Math.abs((await card.boundingBox())!.y - y0)
		if (side === 'ok') expect(moved).toBeLessThan(3)
		else expect(moved).toBeGreaterThan(50)
		await card.click()
		await expect(card).toHaveAttribute('aria-pressed', 'false')
		await page.waitForTimeout(300)
		await g.evaluate((el) => (el.scrollTop = el.scrollHeight))
		const k = g.locator('[data-row-id]').nth(-4)
		const k0 = (await k.boundingBox())!.y
		await k.focus()
		await page.keyboard.press('Enter')
		await page.waitForTimeout(300)
		if (side === 'ok') expect(Math.abs((await k.boundingBox())!.y - k0)).toBeLessThan(3)
		await page.keyboard.press('Enter')
	}
})

markKnown()
