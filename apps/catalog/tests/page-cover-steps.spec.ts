import { expect, test } from '@playwright/test'
import { countBlankFrames, MUSEUM_MEDIA, slowCollection } from './views-helpers'

const WORKS = 8
const STEPS = 6
const IMAGE_DELAY_MS = 400
const coverOf = (index: number) => `${MUSEUM_MEDIA}/w${index}.png`

for (const openIn of ['side', 'center', 'page'] as const) {
	test(`stepping quickly through pages never shows an empty cover (${openIn})`, async ({ page }) => {
		await slowCollection(page, WORKS, IMAGE_DELAY_MS)
		await page.getByTestId('settings-toggle').click()
		await page.getByTestId('settings-layout').click()
		await page.getByTestId('layout-open-in').click()
		await page.getByTestId(`layout-open-in-${openIn}`).click()
		await page.getByTestId('settings-toggle').click()

		const first = page.locator('[data-cell][data-row="w0"][data-field="name"]')
		await first.hover()
		await first.getByTestId('open-row').click()
		const cover = page.getByTestId('item-page').getByTestId('page-hero-img')
		await expect(cover).toHaveJSProperty('complete', true)

		const stop = await countBlankFrames(page, '[data-testid="item-page"] [data-testid="page-hero-img"]')
		for (let step = 0; step < STEPS; step++) await page.getByTestId('page-next').click()
		await expect(cover).toHaveAttribute('src', coverOf(STEPS))
		await expect(cover).toHaveJSProperty('complete', true)
		const frames = await stop()
		expect(frames.all).toBeGreaterThan(STEPS)
		expect(frames.blank).toBe(0)
	})
}
