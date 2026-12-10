// Gallery and board cards in a fast scroll: every card in view shows its picture or, while the
// picture is still on its way, the picture's main color, in every frame.
import { expect, test, type Page } from '@playwright/test'
import { countBareCardFrames, slowCollection } from './views-helpers'

const WORKS = 120
const IMAGE_DELAY_MS = 400
const FLICK_STEPS = 30
const FLICK_STEP_PX = 400

/** Wheels the scroller under the first card quickly downward, a step a frame. */
async function flick(page: Page) {
	const box = (await page.getByTestId('card').first().boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	for (let step = 0; step < FLICK_STEPS; step++) {
		await page.mouse.wheel(0, FLICK_STEP_PX)
		await page.evaluate(() => new Promise(requestAnimationFrame))
	}
}

for (const view of ['Gallery', 'Largest by department'] as const) {
	test(`a fast scroll never shows an empty card cover (${view})`, async ({ page }) => {
		await slowCollection(page, WORKS, IMAGE_DELAY_MS)
		await page.getByRole('tab', { name: view, exact: true }).click()
		await expect(page.getByTestId('card').first()).toBeVisible()

		const stop = await countBareCardFrames(page)
		await flick(page)
		const frames = await stop()
		expect(frames.all).toBeGreaterThanOrEqual(FLICK_STEPS)
		expect(frames.bare).toBe(0)
	})
}
