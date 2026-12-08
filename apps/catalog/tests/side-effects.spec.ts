/**
 * Global side effects in a real browser: a modal dialog locks the page's scroll, makes the
 * page inert and moves focus, and on close gives back only what it set. Another script's change
 * made while the dialog was open survives the close, and focus goes back to the trigger.
 * Bits UI owns the scroll lock: it is counted and touches only the body styles it manages, but
 * gives those back as it found them at the first lock, so another script's change to overflow or
 * pointer-events made while a dialog is open is lost (a library limit).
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
	// The lock (Bits UI's) is applied a tick after opening.
	await expect.poll(async () => (await bodyState(page)).pointer).toBe('none')
	expect((await bodyState(page)).inert).toBeGreaterThan(before.inert)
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
	await expect.poll(async () => (await bodyState(page)).pointer).toBe('none')
	await page.evaluate(() => {
		document.body.style.setProperty('outline-offset', '3px')
		document.body.dataset.other = 'kept'
		const solo = document.querySelector<HTMLElement>('[data-testid="solo"]')!
		solo.setAttribute('aria-hidden', 'false')
	})
	await page.keyboard.press('Escape')
	await expect(page.locator(DIALOG)).toHaveCount(0)
	await expect.poll(async () => (await bodyState(page)).pointer).toBe(before.pointer)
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
