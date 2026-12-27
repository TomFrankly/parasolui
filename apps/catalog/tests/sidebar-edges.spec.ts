import { expect, test, type Page } from '@playwright/test'

/**
 * The catalog's own shell, in each of the kit's layouts. Design rule 35: every row icon in the
 * sidebar, its footer's included, sits on one column. Rule 90: the sidebar's header and the main
 * area's header share one center line, also when the main area is a card set in by the gap
 * (Floating, Inset), so the titles side by side read as one row.
 */
const LAYOUTS = ['flush', 'float', 'inset', 'islands'] as const

async function measure(page: Page) {
	return page.evaluate(() => {
		const nav = document.querySelector('.parasol-sidebar')!
		const left = nav.getBoundingClientRect().left
		// Top-level rows only: a nested row is indented on purpose.
		const icons = [...nav.querySelectorAll<HTMLElement>('.parasol-sidebar-item > .parasol-sidebar-icon')]
			.filter((el) => !el.closest('.parasol-sidebar-sub') && el.getBoundingClientRect().width > 0)
			.map((el) => {
				const r = el.getBoundingClientRect()
				return { what: el.closest('.parasol-sidebar-item')!.textContent!.trim().slice(0, 24), x: Math.round((r.left + r.width / 2 - left) * 2) / 2, foot: !!el.closest('.parasol-sidebar-foot') }
			})
		const center = (el: Element | null) => {
			const r = el?.getBoundingClientRect()
			return r ? Math.round((r.top + r.height / 2) * 2) / 2 : null
		}
		const main = document.querySelector('.parasol-desktop-main')!
		const mainTop = main.getBoundingClientRect().top
		// The main area's first pane head, the one along its top.
		const head = [...main.querySelectorAll('.parasol-list-header, .parasol-page-header, [data-pane-head]')].find((el) => Math.abs(el.getBoundingClientRect().top - mainTop) < 2)
		return { icons, sidebarHead: center(nav.querySelector('.parasol-sidebar-head')), mainHead: center(head ?? null) }
	})
}

for (const layout of LAYOUTS)
	test(`sidebar: one icon column and a header in line with the main area's (${layout})`, async ({ page }) => {
		await page.setViewportSize({ width: 1400, height: 900 })
		await page.goto('/#/part/button')
		await page.locator('.parasol-desktop-main .parasol-list-header').first().waitFor()
		await page.evaluate((l) => (l === 'flush' ? delete document.documentElement.dataset.parasolLayout : (document.documentElement.dataset.parasolLayout = l)), layout)
		await expect.poll(async () => (await measure(page)).mainHead, { timeout: 10_000 }).not.toBeNull()
		const m = await measure(page)
		expect(m.icons.length, 'the sidebar has row icons').toBeGreaterThan(2)
		const columns = new Set(m.icons.map((i) => i.x))
		expect(columns.size, JSON.stringify(m.icons)).toBe(1)
		expect(m.sidebarHead, `sidebar head ${m.sidebarHead}, main head ${m.mainHead}`).toBe(m.mainHead)
	})

/**
 * Sidebar tone Window: the sidebar's text sits on the window, with no fill of its own. Flush has no
 * gap between it and the main area, so its edge line stays; the card layouts' gap is their edge, so
 * there it draws none.
 */
for (const layout of LAYOUTS)
	test(`sidebar tone Window keeps an edge only where there's no gap (${layout})`, async ({ page }) => {
		await page.setViewportSize({ width: 1400, height: 900 })
		await page.goto('/#/part/button')
		await page.locator('.parasol-desktop-main .parasol-list-header').first().waitFor()
		await page.evaluate((l) => {
			const root = document.documentElement.dataset
			if (l === 'flush') delete root.parasolLayout
			else root.parasolLayout = l
			root.parasolSidebar = 'window'
		}, layout)
		const sidebar = page.locator('.parasol-desktop-shell > .parasol-sidebar').first()
		const edge = () => sidebar.evaluate((el) => getComputedStyle(el).boxShadow)
		if (layout === 'flush') await expect.poll(edge).toMatch(/inset/)
		else await expect.poll(edge).toBe('none')
		expect(await sidebar.evaluate((el) => getComputedStyle(el).backgroundImage + ' ' + getComputedStyle(el).backgroundColor)).toBe('none rgba(0, 0, 0, 0)')
	})

/**
 * Islands: a pane docked in the main area splits it into cards, and the gap between two cards is a
 * hole onto the window (its fill, backdrop and pattern, as round the cards), not a strip painted
 * over the main area. Read in pixels: the gap looks the same with the main area hidden.
 */
test('islands: the gap beside a docked pane shows the window', async ({ page }) => {
	await page.setViewportSize({ width: 1400, height: 900 })
	// An entry's page opens in the entry pane, docked beside the list.
	await page.goto('/#/part:button')
	await page.locator('.parasol-desktop-main .parasol-dock[data-open]').first().waitFor()
	await page.evaluate(() => {
		const root = document.documentElement.dataset
		root.parasolLayout = 'islands'
		root.parasolToneWindow = 'deep'
		root.parasolBackdrop = 'mesh'
		// Grain textures the whole window, so a strip of its plain fill can't pass for it.
		root.parasolGrain = 'on'
	})
	// A docked pane in the main area, beside what it opened from.
	const gap = await page.evaluate(() => {
		const dock = [...document.querySelectorAll<HTMLElement>('.parasol-desktop-main .parasol-dock[data-open]')].find((d) => !d.hasAttribute('data-floating') && !d.hasAttribute('data-fill') && d.getBoundingClientRect().width > 0)
		if (!dock) return null
		const body = dock.querySelector<HTMLElement>('.parasol-dock-body')!
		const r = body.getBoundingClientRect()
		const s = parseFloat(getComputedStyle(body)[dock.dataset.side === 'start' ? 'borderRightWidth' : 'borderLeftWidth'])
		const x = dock.dataset.side === 'start' ? r.right - s : r.left
		// The gap's middle stretch, clear of the cards' corners.
		return { x: x + 1, y: r.top + r.height / 3, width: Math.max(1, s - 2), height: r.height / 3 }
	})
	expect(gap, 'the catalog has a pane docked in its main area').not.toBeNull()
	expect(gap!.width, 'the gap is as wide as the pane gap').toBeGreaterThan(2)
	await page.waitForTimeout(300)
	const shown = await page.screenshot({ clip: gap!, animations: 'disabled' })
	await page.addStyleTag({ content: '.parasol-desktop-main { visibility: hidden !important; }' })
	const bare = await page.screenshot({ clip: gap!, animations: 'disabled' })
	expect(shown.equals(bare), 'the gap shows the window behind the main area').toBe(true)
})

/**
 * Floating and Inset: pressing the sidebar's resize edge leaves the main card where it is. While
 * it's held, the drag's shield sits between the sidebar and the main area, which must not give the
 * card its gap back on the sidebar's side.
 */
for (const layout of ['float', 'inset'] as const)
	test(`sidebar: pressing the resize edge doesn't move the main card (${layout})`, async ({ page }) => {
		await page.setViewportSize({ width: 1400, height: 900 })
		await page.goto('/#/part/button')
		await page.locator('.parasol-desktop-main .parasol-list-header').first().waitFor()
		await page.evaluate((l) => (document.documentElement.dataset.parasolLayout = l), layout)
		const main = page.locator('.parasol-desktop-shell > .parasol-desktop-main').first()
		const edge = page.locator('.parasol-sidebar [role="separator"]').first()
		const left = async () => (await main.boundingBox())!.x
		await expect.poll(left).toBeGreaterThan(0)
		const before = await left()
		const box = (await edge.boundingBox())!
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
		await page.mouse.down()
		await expect(page.locator('.parasol-sidebar-shield')).toHaveCount(1)
		expect(await left()).toBe(before)
		await page.mouse.up()
	})
