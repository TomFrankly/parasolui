// Markup's toolbar: its edge is the kit menus' edge in the app's theme (not the text color a bare
// border falls back to outside the kit's parts), and its tools are icons named for assistive tech,
// with a tooltip giving each tool's name and key. Copy Prompt keeps its label where it fits.
import { expect, test, type Page } from '@playwright/test'

const TOOLS = [
	['text', 'Text', 'T'],
	['inspect', 'Inspect', 'I'],
	['tips', 'Tooltips', 'P'],
	['note', 'Note', 'N'],
	['style', 'Style', 'S'],
] as const

async function open(page: Page) {
	await page.goto('/#/solo/part:markupmode')
	await page.getByTestId('markup-example-toggle').click()
	return page.getByTestId('markup-toolbar')
}

test.use({ viewport: { width: 1000, height: 700 } })

test('the toolbar’s edge is the menus’ edge, not the text color', async ({ page }) => {
	const bar = await open(page)
	const [edge, menuEdge, text] = await bar.evaluate((el) => {
		const probe = document.createElement('div')
		probe.style.cssText = 'border: 1px solid var(--color-parasol-menu-border)'
		el.parentElement!.append(probe)
		const out = [getComputedStyle(el).borderTopColor, getComputedStyle(probe).borderTopColor, getComputedStyle(el).color]
		probe.remove()
		return out
	})
	expect(edge).toBe(menuEdge)
	expect(edge).not.toBe(text)
})

test('each tool is an icon with its name, and a tooltip with its name and key', async ({ page }) => {
	const bar = await open(page)
	const group = bar.getByRole('group', { name: 'Tool' })
	for (const [id, name, key] of TOOLS) {
		const button = group.getByRole('button', { name, exact: true })
		await expect(button).toHaveAttribute('data-testid', `markup-tool-${id}`)
		await expect(button).toHaveText('')
		await button.hover()
		const tip = page.getByRole('tooltip')
		await expect(tip).toContainText(name)
		await expect(tip).toContainText(key)
		await page.mouse.move(0, 0)
		await expect(tip).toBeHidden()
	}
	await group.getByRole('button', { name: 'Note', exact: true }).click()
	await expect(group.getByRole('button', { name: 'Note', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('Copy Prompt keeps its label where it fits, and the bar stays one line', async ({ page }) => {
	const bar = await open(page)
	const label = bar.getByTestId('markup-copy').getByText('Copy Prompt')
	await expect(label).toBeVisible()
	const one = async () => {
		const h = (await bar.boundingBox())!.height
		expect(h).toBeLessThan(50)
	}
	await one()
	await page.setViewportSize({ width: 360, height: 700 })
	await expect(label).toBeHidden()
	await expect(bar.getByRole('button', { name: 'Copy Prompt' })).toBeVisible()
	await one()
	// The bar moves back into the window on the frame after the resize.
	await expect
		.poll(async () => {
			const r = (await bar.boundingBox())!
			return r.x + r.width
		})
		.toBeLessThanOrEqual(360)
})
