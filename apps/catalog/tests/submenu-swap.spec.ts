import { expect, test, type Page } from '@playwright/test'

// Moving between two submenu rows swaps their submenus at once (macOS feel), while a pointer
// heading diagonally into the open submenu keeps it. Rule 15's example: “Flow type” and
// “Move to” sit next to each other.

test.beforeEach(async ({ page }) => {
	await page.goto('/#/solo/rule:15')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'rule:15')
	await page.getByRole('button', { name: 'Flow' }).first().click()
})

const center = async (page: Page, name: string) => {
	const r = (await page.getByRole('menuitem', { name }).boundingBox())!
	return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}

/** Times, from the move's start, when Flow type's submenu was gone and Move to's was shown. */
async function watchSwap(page: Page) {
	await page.evaluate(() => {
		const w = window as unknown as { swap: { start: number; aGone: number; bShown: number; done?: boolean } }
		w.swap = { start: performance.now(), aGone: 0, bShown: 0 }
		const tick = () => {
			const subs = [...document.querySelectorAll("[data-slot='dropdown-menu-sub-content']")]
			const now = performance.now() - w.swap.start
			if (!w.swap.aGone && !subs.some((s) => s.textContent?.includes('Capture'))) w.swap.aGone = now
			if (!w.swap.bShown && subs.some((s) => s.textContent?.includes('Personal') && s.getAttribute('data-state') === 'open')) w.swap.bShown = now
			if (!w.swap.done) requestAnimationFrame(tick)
		}
		requestAnimationFrame(tick)
	})
}
const readSwap = (page: Page) => page.evaluate(() => (window as unknown as { swap: { aGone: number; bShown: number } }).swap)

async function openFlowType(page: Page) {
	const a = await center(page, 'Flow type')
	await page.mouse.move(a.x - 30, a.y, { steps: 3 })
	await page.mouse.move(a.x, a.y, { steps: 3 })
	await expect(page.getByRole('menuitem', { name: 'Capture' })).toBeVisible()
	return a
}

test('moving straight to the next submenu row swaps the submenus at once', async ({ page }) => {
	const a = await openFlowType(page)
	const b = await center(page, 'Move to')
	await watchSwap(page)
	await page.mouse.move(a.x, b.y, { steps: 5 })
	await expect(page.getByRole('menuitem', { name: 'Personal' })).toBeVisible()
	await expect(page.getByRole('menuitem', { name: 'Capture' })).toHaveCount(0)
	const t = await readSwap(page)
	// Was: Flow type's submenu faded out after ~360ms and Move to's never opened until the pointer moved again.
	expect(t.bShown).toBeGreaterThan(0)
	expect(t.bShown).toBeLessThan(200)
	expect(t.aGone).toBeLessThan(200)
})

test('stopping on the next submenu row inside the path to the open submenu still swaps them quickly', async ({ page }) => {
	const a = await openFlowType(page)
	const b = await center(page, 'Move to')
	await watchSwap(page)
	// Down and to the right: inside the area Bits UI treats as “on the way to the submenu”.
	await page.mouse.move(a.x + 25, b.y, { steps: 5 })
	await expect(page.getByRole('menuitem', { name: 'Personal' })).toBeVisible()
	await expect(page.getByRole('menuitem', { name: 'Capture' })).toHaveCount(0)
	const t = await readSwap(page)
	expect(t.bShown).toBeLessThan(350)
})

test('a pointer moving diagonally into the open submenu, across the next row, keeps it', async ({ page }) => {
	const a = await openFlowType(page)
	const panel = (await page.locator("[data-slot='dropdown-menu-sub-content']").boundingBox())!
	const to = { x: panel.x + 24, y: panel.y + panel.height - 12 }
	// Through “Move to”'s row on the way, without stopping.
	for (let i = 1; i <= 12; i++) {
		await page.mouse.move(a.x + ((to.x - a.x) * i) / 12, a.y + ((to.y - a.y) * i) / 12)
		await page.waitForTimeout(12)
	}
	await page.waitForTimeout(300)
	await expect(page.getByRole('menuitem', { name: 'Capture' })).toBeVisible()
	await expect(page.getByRole('menuitem', { name: 'Personal' })).toHaveCount(0)
})
