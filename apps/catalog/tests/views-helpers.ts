import type { Locator, Page } from '@playwright/test'

/** The catalog's starter views that show one layout each, by that layout (rule 100 named them for what they show). */
export const STARTER: Record<string, string> = { List: 'Feature list', Gallery: 'Pictures', Board: 'By status' }

/** Sets the current view's layout in its settings, Layout (rule 100: never a second row of layout tabs, nor the view's menu), and closes them. */
export async function pickLayout(page: Page, label: string, within?: Locator) {
	const scope = within ?? page
	const panel = scope.getByTestId('settings-panel').first()
	if (!(await panel.isVisible())) await scope.getByTestId('settings-toggle').first().click()
	await panel.getByTestId('settings-layout').click()
	await panel.getByTestId(`layout-kind-${label.toLowerCase()}`).click()
	await panel.getByTestId('settings-close').click()
}

/** Opens the current view's settings on a page (Properties and Group have no toolbar buttons: they're in Settings). */
export async function settingsPage(page: Page, id: 'fields' | 'group' | 'layout' | 'filter' | 'sort', within?: Locator) {
	const scope = within ?? page
	const panel = scope.getByTestId('settings-panel').first()
	if (!(await panel.isVisible())) await scope.getByTestId('settings-toggle').first().click()
	await panel.getByTestId(`settings-${id}`).click()
}

/** Opens a catalog view by its sidebar name, on fresh sample data. */
export async function openView(page: Page, name: string) {
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
	await page.locator('.parasol-desktop').getByText(name, { exact: true }).first().click()
}

/** Groups the current view by a field, in its settings. */
export async function groupBy(page: Page, field: string) {
	await settingsPage(page, 'group')
	await page.getByTestId('group-field').click()
	await page.getByTestId(`group-by-${field}`).click()
	await page.getByTestId('settings-close').click()
}

/** The first `item` in each of `containers`, each scrolled into view first so a row window draws it. */
export async function firstIn(containers: Locator, item: string) {
	const firsts: Locator[] = []
	for (const container of await containers.all()) {
		await container.scrollIntoViewIfNeeded()
		const items = container.locator(item)
		if (await items.count()) firsts.push(items.first())
	}
	return firsts
}

/** Hovers each target and lists the ones another element draws over (corners, edges, center). */
export async function covered(targets: Locator[]) {
	const found: string[] = []
	for (const [index, target] of targets.entries()) {
		await target.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
		await target.hover()
		const over = await target.evaluate((el) => {
			const box = el.getBoundingClientRect()
			const left = Math.max(box.left, 0)
			const right = Math.min(box.right, innerWidth)
			for (const y of [box.top + 1, box.top + box.height / 2, box.bottom - 1])
				for (const x of [left + 8, (left + right) / 2, right - 8]) {
					const top = document.elementFromPoint(x, y)
					if (top && !el.contains(top)) return `${Math.round(y - box.top)}px down: ${top.className || top.tagName}`
				}
			return ''
		})
		if (over) found.push(`${index}: ${over}`)
	}
	return found
}
