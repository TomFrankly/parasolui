import { expect, test, type Locator, type Page } from '@playwright/test'
import { STARTER, openView } from './views-helpers'

// The edge fade is for narrow lists; a view's wide surfaces scroll without one unless the app
// turns it on (ViewHost's edgeFade).

/** Scrolls `scroller` to the middle of what it holds and reads its mask once the fade has repainted. */
async function maskMidway(scroller: Locator) {
	return scroller.evaluate(async (el) => {
		el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
		el.dispatchEvent(new Event('scroll'))
		await new Promise(requestAnimationFrame)
		return { clipped: el.scrollHeight - el.clientHeight > 2, mask: getComputedStyle(el).maskImage, top: el.hasAttribute('data-fade-top') }
	})
}

async function short(page: Page) {
	// Short enough that each surface scrolls.
	await page.setViewportSize({ width: 1280, height: 420 })
}

for (const [layout, testId] of [['List', 'list'], ['Gallery', 'gallery'], ['Board', 'board']] as const) {
	test(`a ${layout} view's scroller has no edge fade by default`, async ({ page }) => {
		await short(page)
		await openView(page, STARTER[layout])
		const surface = page.getByTestId(testId)
		await expect(surface).toBeVisible()
		// A board fades nothing at its own level: it's each column that scrolls.
		const scroller = layout === 'Board' ? surface.locator('.dv-cards').first() : surface
		const seen = await maskMidway(scroller)
		expect(seen.clipped, 'the surface scrolls, so a fade would show').toBe(true)
		expect(seen).toMatchObject({ mask: 'none', top: false })
	})
}

for (const [part, scroller] of [['listpane', '[role="listbox"]'], ['sidebar', '.parasol-sidebar-body']] as const) {
	test(`a ${part}'s list fades its clipped ends`, async ({ page }) => {
		await short(page)
		await page.goto(`/#/solo/part:${part}`)
		const list = page.locator(scroller).first()
		await expect(list).toBeVisible()
		const seen = await maskMidway(list)
		expect(seen.clipped, 'the list scrolls, so it can fade').toBe(true)
		expect(seen.mask).not.toBe('none')
		expect(seen.top).toBe(true)
	})
}
