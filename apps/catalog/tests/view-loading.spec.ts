// ViewHost's loading state: each layout draws a skeleton of itself while its rows are on
// their way (design rule 12), and a long load says "Taking longer than usual" in a passing line
// that goes with the load. Run on ViewHost's example (#/solo/part:viewhost), which starts loading.
import { expect, test, type Page } from '@playwright/test'
import { pickLayout } from './views-helpers'

const SHOTS = process.env.SHOTS

async function open(page: Page) {
	await page.goto('/#/solo/part:viewhost')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:viewhost')
	return page.getByTestId('example-viewhost')
}

const layouts = [
	{ kind: 'table', label: 'Table', item: 'skeleton-row', min: 8 },
	{ kind: 'list', label: 'List', item: 'skeleton-row', min: 6 },
	{ kind: 'gallery', label: 'Gallery', item: 'skeleton-card', min: 3 },
	{ kind: 'board', label: 'Board', item: 'skeleton-card', min: 3 },
] as const

for (const l of layouts) {
	test(`the ${l.kind} loads as a skeleton of itself`, async ({ page }) => {
		const host = await open(page)
		await pickLayout(page, l.label, host)
		const sk = host.getByTestId('view-skeleton')
		await expect(sk).toHaveAttribute('data-kind', l.kind)
		await expect(sk).toHaveAttribute('aria-hidden', 'true')
		await expect(host.locator('[aria-busy="true"]')).toHaveCount(1)
		expect(await sk.getByTestId(l.item).count()).toBeGreaterThanOrEqual(l.min)
		// The skeleton holds the layout's own place: no empty state, no Add row, no layout yet.
		await expect(host.getByTestId(l.kind)).toHaveCount(0)
		await expect(host.getByText('Add row')).toHaveCount(0)
		// It fades in after a beat, then is fully there.
		await expect.poll(() => sk.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')

		if (l.kind === 'table') {
			// The real column names at their widths, over the rows.
			await expect(sk).toContainText('Feature')
			const head = await sk.getByText('Feature', { exact: true }).boundingBox()
			const row = await sk.getByTestId('skeleton-row').first().boundingBox()
			expect(head!.y).toBeLessThan(row!.y)
		}
		if (l.kind === 'board') await expect(sk.getByTestId('skeleton-column').first()).toBeVisible()
		if (l.kind === 'gallery') {
			// Cards side by side, as the gallery lays them out.
			const [a, b] = await Promise.all([0, 1].map((i) => sk.getByTestId('skeleton-card').nth(i).boundingBox()))
			expect(Math.abs(a!.y - b!.y)).toBeLessThan(1)
			expect(b!.x).toBeGreaterThan(a!.x)
		}
		if (SHOTS) await host.screenshot({ path: `${SHOTS}/loading-${l.kind}.png` })

		// Loaded: the layout takes the skeleton's place.
		await page.getByTestId('example-loading').click()
		await expect(host.getByTestId('view-skeleton')).toHaveCount(0)
		await expect(host.getByTestId(l.kind)).toBeVisible()
		await expect(host.locator('[aria-busy="true"]')).toHaveCount(0)
	})
}

test('a long load says so in a passing line, which goes with the load', async ({ page }) => {
	const host = await open(page)
	const status = host.getByTestId('view-slow')
	await expect(status).toHaveAttribute('role', 'status')
	await expect(host.getByTestId('view-slow-line')).toHaveCount(0)
	// On its own after slowAfter (the example's 6s).
	await expect(host.getByTestId('view-slow-line')).toHaveText('Taking longer than usual…', { timeout: 9000 })
	// It sits over the skeleton at the view's foot: not a banner that pushes the layout down.
	const line = (await host.getByTestId('view-slow-line').boundingBox())!
	const box = (await host.boundingBox())!
	expect(line.y).toBeGreaterThan(box.y + box.height / 2)
	if (SHOTS) await host.screenshot({ path: `${SHOTS}/loading-slow.png` })
	await page.getByTestId('example-loading').click()
	await expect(host.getByTestId('view-slow')).toHaveCount(0)
	await expect(page.getByText('Taking longer than usual…')).toHaveCount(0)
})

test('the app can say a load is slow at once', async ({ page }) => {
	const host = await open(page)
	await page.getByTestId('example-slow').click()
	await expect(host.getByTestId('view-slow-line')).toBeVisible()
	await page.getByTestId('example-slow').click()
	await expect(host.getByTestId('view-slow-line')).toHaveCount(0)
})

test('the skeleton holds still with reduced motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	const host = await open(page)
	const bar = host.locator('.parasol-skeleton').first()
	await expect(bar).toBeVisible()
	expect(await bar.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
	await page.emulateMedia({ reducedMotion: 'no-preference' })
	await page.evaluate(() => document.documentElement.setAttribute('data-parasol-motion', 'reduced'))
	expect(await bar.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
})
