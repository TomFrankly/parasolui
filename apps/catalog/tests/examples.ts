import { readdirSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { themes } from '../../../packages/tokens/generated/themes'

// What the specs that visit every example alone (#/solo/<id>) share: the ids, and how to find
// what an example opens.

const dir = new URL('../src/examples/', import.meta.url)
const files = readdirSync(dir, { withFileTypes: true })
	.filter((d) => d.isDirectory())
	.flatMap((d) =>
		readdirSync(new URL(`${d.name}/`, dir))
			.filter((f) => f.endsWith('.svelte') && !f.endsWith('.dont.svelte'))
			.map((f) => `${d.name}:${f.slice(0, -'.svelte'.length)}`),
	)

/** Every example file's entry, then every theme's preview. */
export const exampleIds = [...files, ...themes.map((t) => `theme:${t}`)]

/** What opens: a trigger the kit marks as one, closed now. */
export const TRIGGERS = '[data-testid="solo"] :is([aria-haspopup]:not([aria-haspopup="false"]), [aria-expanded="false"]):not([disabled], [aria-disabled="true"])'
// A kit popover's content has no role, so it's found by its slot.
const POPUPS = ':is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [data-slot$="-content"][data-state="open"]):visible'
/** At most this many triggers are tried per example, so one with a long list stays quick. */
export const MAX_TRIGGERS = 12

/** Marks what is on the page now, so `opened` finds only what a trigger adds (not a list always shown). */
export const markPopups = (page: Page) => page.locator(POPUPS).evaluateAll((els) => els.forEach((el) => el.setAttribute('data-smoke-before', '')))
export const opened = (page: Page) => page.locator(`${POPUPS}:not([data-smoke-before])`)

/** Each trigger in turn, opened, handed to `inspect`, then closed with Escape. Returns the triggers Escape didn't close. */
export async function eachOpened(page: Page, inspect: (name: string) => Promise<void>) {
	const stuck: string[] = []
	await markPopups(page)
	for (const trigger of (await page.locator(TRIGGERS).all()).slice(0, MAX_TRIGGERS)) {
		if (!(await trigger.isVisible())) continue
		const name = (await trigger.getAttribute('aria-label')) ?? (await trigger.textContent())?.trim().slice(0, 40) ?? ''
		await trigger.click()
		await page.waitForTimeout(250)
		await inspect(name)
		for (let i = 0; i < 3 && (await opened(page).count()); i++) {
			await page.keyboard.press('Escape')
			await page.waitForTimeout(150)
		}
		if (await opened(page).count()) stuck.push(name)
	}
	return stuck
}

/** Unmounts the example (through an entry that doesn't exist) and mounts it again, without a reload. */
export async function remount(page: Page, id: string) {
	await page.evaluate(() => (location.hash = '#/solo/__none'))
	await expect(page.getByTestId('solo-missing')).toBeVisible()
	await page.evaluate((id) => (location.hash = `#/solo/${id}`), id)
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', id)
	await expect(page.getByTestId('solo-missing')).toHaveCount(0)
	await markPopups(page)
}
