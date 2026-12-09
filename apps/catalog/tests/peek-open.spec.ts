// Every way a page opens (side peek, center peek, full page) draws it once: from its first frame to
// the settled one it is the same element, drawing the same content at full opacity, with no view
// transition in between. A center peek and a full page open and close on the first frame after
// the action, already in their final box; a side peek slides in.
import { expect, test, type Page } from '@playwright/test'
import { STARTER, framesUntilSettled, type Frame } from './views-helpers'

async function gallery(page: Page, openIn: string) {
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await page.locator('.parasol-desktop').getByText(STARTER.Gallery, { exact: true }).first().click()
	await page.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('layout-open-in').click()
	await page.getByTestId(`layout-open-in-${openIn}`).click()
	await page.getByTestId('settings-toggle').click()
}

/** The frames from the first one that shows the page: each shows it whole, as the settled one does. */
function drawnOnce(frames: Frame[]) {
	const shown = frames.slice(frames.findIndex((f) => f.box))
	const settled = frames.at(-1)!
	for (const f of shown) {
		expect(f, 'the page is drawn once, whole, from its first frame').toMatchObject({ node: settled.node, drawn: settled.drawn, opacity: 1, transition: false })
		expect(f.box?.slice(2), 'its size never changes').toEqual(settled.box?.slice(2))
	}
	return shown
}

for (const [openIn, surface] of [
	['side', '[data-testid="item-page"]'],
	['center', '[data-testid="center-peek"]'],
	['page', '.dv-full'],
] as const) {
	test(`a page opened in ${openIn} is drawn once as it opens`, async ({ page }) => {
		await gallery(page, openIn)
		const card = page.locator('[data-testid="card"][data-row-id="f1"]')
		const opening = await framesUntilSettled(page, surface, () => card.click())
		const shown = drawnOnce(opening.filter((f) => f.after))
		const settled = opening.at(-1)!
		if (openIn === 'side') {
			expect(new Set(shown.map((f) => f.box?.[0])).size, 'the side peek slides in').toBeGreaterThan(1)
			return
		}
		expect(opening.find((f) => f.after)?.box, 'it opens on the first frame, in its final box').toEqual(settled.box)
		await page.getByTestId('page-title').blur()
		const closing = await framesUntilSettled(page, surface, () => page.keyboard.press('Escape'))
		expect(closing.find((f) => f.after)?.box, 'it closes on the first frame').toBeNull()
	})
}
