// The Graph layout in the catalog (part:graphof): arrows from the After property, a card dragged
// to a new place (⌘Z puts it back), a link drawn from a card's dot, an arrow picked and unlinked,
// and a read-only source with no dots.
import { expect, test, type Page } from '@playwright/test'

async function open(page: Page) {
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/solo/part:graphof')
	const ex = page.getByTestId('graph-example')
	await expect(ex.getByTestId('graph-arrow')).toHaveCount(7)
	return ex
}
const node = (ex: ReturnType<Page['getByTestId']>, id: string) => ex.locator(`[data-node="${id}"]`)

test('the graph draws arrows by After and moves a card, with undo', async ({ page }) => {
	const ex = await open(page)
	const sandbox = node(ex, 'sandbox')
	const before = await sandbox.boundingBox()
	await page.mouse.move(before!.x + 40, before!.y + 20)
	await page.mouse.down()
	await page.mouse.move(before!.x + 140, before!.y + 220, { steps: 6 })
	await page.mouse.up()
	await expect.poll(async () => (await sandbox.boundingBox())!.y).toBeGreaterThan(before!.y + 150)
	// A drag isn't a click: no page opened.
	await expect(page.getByTestId('item-page')).toHaveCount(0)
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(async () => (await sandbox.boundingBox())!.y).toBeCloseTo(before!.y, 0)
})

test('a link drawn from a dot adds an arrow; a picked arrow unlinks with Delete', async ({ page }) => {
	const ex = await open(page)
	const from = node(ex, 'sandbox')
	await from.hover()
	const dot = from.getByTestId('graph-dot')
	const d = await dot.boundingBox()
	const to = await node(ex, 'finale').boundingBox()
	await page.mouse.move(d!.x + d!.width / 2, d!.y + d!.height / 2)
	await page.mouse.down()
	await page.mouse.move(to!.x + 40, to!.y + 20, { steps: 8 })
	await page.mouse.up()
	const arrow = ex.locator('[data-testid="graph-arrow"][data-from="sandbox"][data-to="finale"]')
	await expect(arrow).toHaveCount(1)
	await expect(ex.getByTestId('graph-arrow')).toHaveCount(8)
	await arrow.locator('.dv-arrow-hit').dispatchEvent('pointerdown', { button: 0 })
	await expect(arrow).toHaveClass(/picked/)
	await page.keyboard.press('Delete')
	await expect(ex.getByTestId('graph-arrow')).toHaveCount(7)
})

test('read-only shows the same arrows with no dots', async ({ page }) => {
	const ex = await open(page)
	await expect(ex.getByTestId('graph-dot')).toHaveCount(7)
	await page.getByTestId('graph-read-only').click()
	await expect(ex.getByTestId('graph-arrow')).toHaveCount(7)
	await expect(ex.getByTestId('graph-dot')).toHaveCount(0)
})
