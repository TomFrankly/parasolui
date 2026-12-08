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
