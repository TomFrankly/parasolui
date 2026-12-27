/**
 * Global side effects in a real browser: a modal dialog makes the page inert and moves focus,
 * and on close gives back only what it set. Another script's change made while the dialog was
 * open survives the close, and focus goes back to the trigger.
 * The catalog is a full-window shell (DesktopShell fill="window"), which already holds the page,
 * so its dialogs leave Bits UI's body scroll lock (overflow and pointer-events on <body>) off
 * (root-hold.ts): the body's styles never change. Without a shell the lock is Bits UI's, unit
 * tested in packages/ui/src/root-hold.test.ts.
 * The counting itself (two holds released in either order, releasing twice, nested kept
 * elements) is unit tested in packages/ui/src/inert.test.ts and modalRoom.test.ts.
 */
import { expect, test, type Page } from '@playwright/test'

const DIALOG = '[role="dialog"], [role="alertdialog"]'

async function openDialog(page: Page, name: string) {
	await page.goto('/#/solo/part:dialog')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:dialog')
	const trigger = page.getByTestId('solo').getByRole('button', { name })
	await trigger.click()
	await expect(page.locator(DIALOG)).toBeVisible()
	return trigger
}

const bodyState = (page: Page) =>
	page.evaluate(() => ({
		overflow: document.body.style.overflow,
		pointer: document.body.style.pointerEvents,
		inert: [...document.body.querySelectorAll('[inert]')].length,
		hidden: [...document.body.querySelectorAll('[aria-hidden="true"]:not(svg, svg *, [data-icon])')].length,
	}))

test('a dialog gives back the page as it found it, and focus to its trigger', async ({ page }) => {
	await page.goto('/#/solo/part:dialog')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:dialog')
	const before = await bodyState(page)
	const trigger = await openDialog(page, 'Rename flow')
	await expect.poll(async () => (await bodyState(page)).inert).toBeGreaterThan(before.inert)
	// The shell holds the page, so the body's scroll lock stays off.
	const open = await bodyState(page)
	expect({ overflow: open.overflow, pointer: open.pointer }).toEqual({ overflow: before.overflow, pointer: before.pointer })
	await page.keyboard.press('Escape')
	await expect(page.locator(DIALOG)).toHaveCount(0)
	await expect.poll(() => bodyState(page)).toEqual(before)
	await expect(trigger).toBeFocused()
})

test('what another script set on the page while the dialog was open survives its close', async ({ page }) => {
	await page.goto('/#/solo/part:dialog')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:dialog')
	const before = await bodyState(page)
	await openDialog(page, 'Rename flow')
	await expect.poll(async () => (await bodyState(page)).inert).toBeGreaterThan(before.inert)
	await page.evaluate(() => {
		document.body.style.setProperty('outline-offset', '3px')
		document.body.dataset.other = 'kept'
		const solo = document.querySelector<HTMLElement>('[data-testid="solo"]')!
		solo.setAttribute('aria-hidden', 'false')
	})
	await page.keyboard.press('Escape')
	await expect(page.locator(DIALOG)).toHaveCount(0)
	await expect.poll(async () => (await bodyState(page)).inert).toBe(before.inert)
	const after = await page.evaluate(() => ({
		outline: document.body.style.getPropertyValue('outline-offset'),
		other: document.body.dataset.other,
		soloHidden: document.querySelector('[data-testid="solo"]')!.getAttribute('aria-hidden'),
	}))
	expect(after).toEqual({ outline: '3px', other: 'kept', soloHidden: 'false' })
})

test('opening and closing quickly, over and over, leaves no lock behind', async ({ page }) => {
	await page.goto('/#/solo/part:dialog')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:dialog')
	const before = await bodyState(page)
	const trigger = page.getByTestId('solo').getByRole('button', { name: 'Rename flow' })
	for (let i = 0; i < 5; i++) {
		await trigger.click()
		await expect(page.locator(DIALOG)).toBeVisible()
		await page.keyboard.press('Escape')
	}
	await expect(page.locator(DIALOG)).toHaveCount(0)
	await expect.poll(() => bodyState(page)).toEqual(before)
})
