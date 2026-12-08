import { expect, test } from '@playwright/test'

// The kit ContextMenu, through its catalog example: a page's blocks sharing one menu.

test.beforeEach(async ({ page }) => {
	await page.goto('/#/solo/part:contextmenu')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:contextmenu')
})

test('right-click opens it at the pointer; keys walk it; Esc closes it', async ({ page }) => {
	const block = page.getByTestId('block-2')
	const box = (await block.boundingBox())!
	await block.click({ button: 'right', position: { x: box.width - 40, y: box.height / 2 } })
	const menu = page.getByRole('menu')
	await expect(menu).toBeVisible()
	// Hangs from the pointer, not the block's corner.
	const at = (await menu.boundingBox())!
	expect(Math.abs(at.x - (box.x + box.width - 40))).toBeLessThan(12)

	await page.keyboard.press('ArrowDown')
	await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused()
	await page.keyboard.press('ArrowDown')
	await expect(page.getByRole('menuitem', { name: 'Move up' })).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(menu).toHaveCount(0)
	await expect(page.getByTestId('last')).toContainText('Moved “Leave early')
})

test('the grip opens it from the keyboard and Esc puts focus back on the grip', async ({ page }) => {
	const grip = page.getByTestId('block-3').getByRole('button', { name: 'Block menu' })
	await grip.focus()
	await page.keyboard.press('Enter')
	const menu = page.getByRole('menu')
	await expect(menu).toBeVisible()
	await expect(grip).toHaveAttribute('aria-expanded', 'true')
	await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused()

	// → opens Turn into, Esc closes the submenu first, then the menu.
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('ArrowDown')
	await expect(page.getByRole('menuitem', { name: 'Turn into' })).toBeFocused()
	await page.keyboard.press('ArrowRight')
	await expect(page.getByRole('menuitem', { name: 'Text', exact: true })).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(page.getByRole('menu')).toHaveCount(1)
	await expect(page.getByRole('menuitem', { name: 'Turn into' })).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect(grip).toBeFocused()
	await expect(grip).toHaveAttribute('aria-expanded', 'false')
})

test('⇧F10 on the focused grip opens it; a disabled action stays grayed out', async ({ page }) => {
	const grip = page.getByTestId('block-1').getByRole('button', { name: 'Block menu' })
	await grip.focus()
	await page.keyboard.press('Shift+F10')
	await expect(page.getByRole('menu')).toBeVisible()
	// The first block can't move up.
	await expect(page.getByRole('menuitem', { name: 'Move up' })).toHaveAttribute('data-disabled', '')
	await page.keyboard.press('Escape')
	await expect(grip).toBeFocused()
})

test('a click on the open grip closes it; a submenu row runs for the block it was opened on', async ({ page }) => {
	const grip = page.getByTestId('block-2').getByRole('button', { name: 'Block menu' })
	await page.getByTestId('block-2').hover()
	await grip.click()
	await expect(page.getByRole('menu')).toBeVisible()
	await grip.click()
	await expect(page.getByRole('menu')).toHaveCount(0)

	await page.getByTestId('block-2').click({ button: 'right' })
	await page.getByRole('menuitem', { name: 'Turn into' }).click()
	await page.getByRole('menuitem', { name: 'Heading' }).click()
	await expect(page.getByTestId('block-2')).toHaveAttribute('data-kind', 'Heading')
	await expect(page.getByTestId('last')).toContainText('into Heading')
})

test('a right-click on another block moves the menu there; Tab closes it and moves on from the grip', async ({ page }) => {
	// Left of where the menu hangs, so the menu doesn't cover the second right-click.
	await page.getByTestId('block-1').click({ button: 'right', position: { x: 200, y: 8 } })
	const first = (await page.getByRole('menu').boundingBox())!
	await page.getByTestId('block-3').click({ button: 'right', position: { x: 60, y: 8 } })
	await expect(page.getByRole('menu')).toHaveCount(1)
	await expect.poll(async () => (await page.getByRole('menu').boundingBox())!.y).toBeGreaterThan(first.y + 20)
	await page.getByRole('menuitem', { name: 'Duplicate' }).click()
	await expect(page.getByTestId('last')).toContainText('Duplicated “Pack the folding')

	const grips = page.getByRole('button', { name: 'Block menu' })
	await grips.nth(0).focus()
	await page.keyboard.press('Enter')
	await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeFocused()
	await page.keyboard.press('Tab')
	await expect(page.getByRole('menu')).toHaveCount(0)
	await expect(grips.nth(1)).toBeFocused()
})
