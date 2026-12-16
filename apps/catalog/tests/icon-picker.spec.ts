// IconPicker in the browser: Lucide from the catalog's own copy, the search keeping focus while the arrows move across the grid by row, Enter picking, Color recoloring the icon in use,
// Recent joining the rail, Remove, Emoji's list (Iconify's API is mocked: no network), and the catalog's own
// Artworks source (the dev server's museum data, scripts/museum.mjs).
import { expect, test } from '@playwright/test'
import { markKnown } from './known'

const EMOJI_REPLY = {
	prefix: 'noto',
	categories: { 'Smileys & Emotion': ['grinning-face'], 'Food & Drink': ['hot-beverage'] },
	chars: { '1f600': 'grinning-face', '2615': 'hot-beverage' },
}

test.beforeEach(async ({ page }) => {
	// The last route added is tried first.
	await page.route('https://api.iconify.design/**', (r) => r.fulfill({ status: 404, body: '' }))
	await page.route('https://api.iconify.design/collection?prefix=noto**', (r) => r.fulfill({ json: EMOJI_REPLY }))
	await page.goto('/#/solo/part:iconpicker')
})

test('opens on Lucide at the icon in use', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	await expect(picker.getByRole('tab', { name: 'Lucide' })).toHaveAttribute('data-state', 'active')
	await expect(picker.getByRole('option', { name: 'Rocket' })).toHaveAttribute('aria-current', 'true')
})

test('the search keeps focus: arrows move the grid, ⌥ arrows the text; Shift+Tab goes straight to the rail', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	const search = picker.getByRole('combobox', { name: 'Search Lucide' })
	await search.fill('hous')
	await expect(picker.getByRole('option').first()).toHaveAccessibleName('House')
	await search.press('ArrowRight')
	await expect(search).toBeFocused()
	const id = await search.getAttribute('aria-activedescendant')
	await expect(page.locator(`[id="${id}"]`)).not.toHaveAccessibleName('House')
	// ⌥← moves the caret a word, not the grid.
	await search.press('Alt+ArrowLeft')
	await expect(search).toHaveAttribute('aria-activedescendant', id!)
	await search.press('Shift+Tab')
	await expect(picker.getByRole('tab', { name: 'Lucide' })).toBeFocused()
	await page.keyboard.press('Tab')
	await expect(search).toBeFocused()
})

test('⌘] and ⌘[ go to the next and previous source without leaving the search', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	await picker.getByRole('combobox', { name: 'Search Lucide' }).focus()
	const url = page.url()
	await page.keyboard.press('ControlOrMeta+BracketRight')
	await expect(picker.getByRole('tab', { name: 'Tabler' })).toHaveAttribute('data-state', 'active')
	await expect(picker.getByRole('combobox', { name: 'Search Tabler' })).toBeFocused()
	await page.keyboard.press('ControlOrMeta+BracketLeft')
	await expect(picker.getByRole('tab', { name: 'Lucide' })).toHaveAttribute('data-state', 'active')
	await expect(picker.getByRole('combobox', { name: 'Search Lucide' })).toBeFocused()
	expect(page.url()).toBe(url)
})

test('search, arrows by row, Enter picks; Recent joins the rail', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	const search = picker.getByRole('combobox', { name: 'Search Lucide' })
	await search.fill('house')
	await expect(picker.getByRole('option').first()).toHaveAccessibleName('House')
	const first = await picker.getByRole('option').nth(0).boundingBox()
	await search.press('ArrowDown')
	const id = await search.getAttribute('aria-activedescendant')
	const below = await page.locator(`[id="${id}"]`).boundingBox()
	expect(Math.round(below!.x)).toBe(Math.round(first!.x))
	expect(below!.y).toBeGreaterThan(first!.y)
	await search.press('ArrowUp')
	await search.press('Enter')
	await expect(page.getByTestId('icon-picked')).toHaveText(/Picked: House/)
	await expect(picker.getByRole('tab').first()).toHaveAccessibleName('Recent')
})

test('Color recolours the icon in use; Remove clears it', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	await picker.getByRole('button', { name: 'Color' }).click()
	await page.getByRole('radio', { name: 'Teal' }).click()
	const color = await page.getByTestId('icon-picked').locator('[data-icon-type="icon"]').evaluate((el) => (el as HTMLElement).style.color)
	expect(color).toBe('var(--parasol-hue-teal-text)')
	await picker.getByRole('button', { name: 'Remove' }).click()
	await expect(page.getByTestId('icon-picked')).toHaveText(/no icon/)
})

test('Emoji load when first shown, in groups, and search', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	await picker.getByRole('tab', { name: 'Emoji' }).click()
	await expect(picker.getByRole('option')).toHaveCount(2)
	await expect(picker.getByText('Smileys & Emotion')).toBeVisible()
	await picker.getByRole('combobox', { name: 'Search Emoji' }).fill('hot')
	await expect(picker.getByRole('option')).toHaveCount(1)
	await picker.getByRole('option', { name: 'Hot beverage' }).click()
	await expect(page.getByTestId('icon-picked')).toHaveText(/Hot beverage/)
})

test('the simple picker has no rail', async ({ page }) => {
	const simple = page.getByTestId('icon-picker-simple')
	await expect(simple.getByRole('tablist')).toHaveCount(0)
	await expect(simple.getByRole('option').first()).toBeVisible()
})

test('an app’s own source: Artworks, a page at a time, by title', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	await picker.getByRole('tab', { name: 'Artworks' }).click()
	const grid = picker.getByRole('listbox', { name: 'Page icon' })
	await expect(grid.getByRole('option', { name: 'Belt clasp', exact: true })).toBeVisible()
	// A page or two to start (the next one loads while the end is still a screen away), not all 400.
	expect(await grid.getByRole('option').count()).toBeLessThanOrEqual(192)
	// Scrolling to the end adds the next pages, until every one is in.
	await expect
		.poll(async () => {
			await grid.locator('..').evaluate((el) => (el.scrollTop = el.scrollHeight))
			return grid.getByRole('option', { name: "Woman's Dress", exact: true }).count()
		})
		.toBe(1)
	const search = picker.getByRole('combobox', { name: 'Search Artworks' })
	await search.fill('harvesters')
	await expect(grid.getByRole('option').first()).toHaveAccessibleName('The Harvesters')
	await search.fill('harvestrs')
	await search.press('Enter')
	await expect(page.getByTestId('icon-picked')).toHaveText(/Picked: The Harvesters/)
})

test('right-click: the icon menu, with the set’s link and attribution', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write'])
	const picker = page.getByTestId('icon-picker')
	await picker.getByRole('combobox', { name: 'Search Lucide' }).fill('house')
	await picker.getByRole('option', { name: 'House', exact: true }).click({ button: 'right' })
	const menu = page.getByTestId('icon-picker-menu')
	await expect(menu.getByRole('menuitem')).toHaveText([/Look closer/, /Select/, /Copy icon name/, /Copy SVG/, /Copy attribution/, /Open on Lucide/])
	await menu.locator('[data-action="browse.credit"]').click()
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^“House” by Lucide Contributors, from Lucide, ISC \(https:\/\/lucide\.dev\/icons\/house/)
	await expect(picker).toBeVisible()
	await picker.getByRole('option', { name: 'House', exact: true }).click({ button: 'right' })
	await menu.locator('[data-action="icon.copySvg"]').click()
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg".*<\/svg>$/s)
})

test('Look closer: Space shows a big icon under the grid that follows the arrows; Space closes it and the picker stays', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	const search = picker.getByRole('combobox', { name: 'Search Lucide' })
	await search.fill('house')
	await expect(picker.getByRole('option').first()).toHaveAccessibleName('House')
	await search.press('ArrowDown')
	await search.press('ArrowUp')
	await search.press('Space')
	const peek = page.getByTestId('icon-picker-peek')
	await expect(peek).toBeVisible()
	await expect(peek).toContainText('House')
	await expect(page.getByTestId('icon-picker-peek-credit')).toContainText('Lucide Contributors')
	await expect(search).toBeFocused()
	const first = await peek.locator('.parasol-source-peek-name').textContent()
	await search.press('ArrowRight')
	await expect(peek.locator('.parasol-source-peek-name')).not.toHaveText(first!)
	await search.press('Space')
	await expect(peek).toHaveCount(0)
	await expect(search).toHaveValue('house')
	await expect(picker).toBeVisible()
	// Escape closes it too, without clearing the search.
	await search.press('Space')
	await expect(peek).toBeVisible()
	await search.press('Escape')
	await expect(peek).toHaveCount(0)
	await expect(search).toHaveValue('house')
})

test('Space in a card’s menu is Look closer, with no row highlighted and the pointer anywhere', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	await picker.getByRole('combobox', { name: 'Search Lucide' }).fill('house')
	const house = picker.getByRole('option', { name: 'House', exact: true })
	await house.click({ button: 'right' })
	const menu = page.getByTestId('icon-picker-menu')
	await expect(menu).toBeVisible()
	const box = (await menu.boundingBox())!
	await page.mouse.move(box.x + box.width + 40, box.y + box.height + 40)
	await page.keyboard.press('Space')
	await expect(menu).toHaveCount(0)
	await expect(page.getByTestId('icon-picker-peek')).toContainText('House')
})

test('a source’s own actions: the Artworks menu and Recent’s Remove from Recent', async ({ page }) => {
	const picker = page.getByTestId('icon-picker')
	await picker.getByRole('tab', { name: 'Artworks' }).click()
	await picker.getByRole('combobox', { name: 'Search Artworks' }).fill('harvesters')
	await picker.getByRole('option').first().click({ button: 'right' })
	const menu = page.getByTestId('icon-picker-menu')
	await expect(menu.locator('[data-action="artwork.copyAccession"]')).toHaveText(/Copy accession number/)
	await expect(menu.locator('[data-action="browse.link"]')).toHaveText(/Open on The Met/)
	await page.keyboard.press('Escape')
	await picker.getByRole('option').first().click()
	await picker.getByRole('tab', { name: 'Recent' }).click()
	await picker.getByRole('option', { name: /The Harvesters/ }).click({ button: 'right' })
	// Recent's icon says where it came from: the Artworks source's link.
	await expect(menu.locator('[data-action="browse.link"]')).toHaveText(/Open on The Met/)
	await menu.locator('[data-action="recent.remove"]').click()
	await expect(picker.getByRole('option', { name: /The Harvesters/ })).toHaveCount(0)
})

markKnown()
