import { expect, test, type Page } from '@playwright/test'

/**
 * The catalog's own shell, in each of the kit's layouts. Design rule 35: every row icon in the
 * sidebar, its footer's included, sits on one column. Rule 90: the sidebar's header and the main
 * area's header share one center line, also when the main area is a card set in by the gap
 * (Floating, Inset), so the titles side by side read as one row.
 */
const LAYOUTS = ['flush', 'float', 'inset', 'islands'] as const

async function measure(page: Page) {
	return page.evaluate(() => {
		const nav = document.querySelector('.parasol-sidebar')!
		const left = nav.getBoundingClientRect().left
		// Top-level rows only: a nested row is indented on purpose.
		const icons = [...nav.querySelectorAll<HTMLElement>('.parasol-sidebar-item > .parasol-sidebar-icon')]
			.filter((el) => !el.closest('.parasol-sidebar-sub') && el.getBoundingClientRect().width > 0)
			.map((el) => {
				const r = el.getBoundingClientRect()
				return { what: el.closest('.parasol-sidebar-item')!.textContent!.trim().slice(0, 24), x: Math.round((r.left + r.width / 2 - left) * 2) / 2, foot: !!el.closest('.parasol-sidebar-foot') }
			})
		const center = (el: Element | null) => {
			const r = el?.getBoundingClientRect()
			return r ? Math.round((r.top + r.height / 2) * 2) / 2 : null
		}
		const main = document.querySelector('.parasol-desktop-main')!
		const mainTop = main.getBoundingClientRect().top
		// The main area's first pane head, the one along its top.
		const head = [...main.querySelectorAll('.parasol-list-header, .parasol-page-header, [data-pane-head]')].find((el) => Math.abs(el.getBoundingClientRect().top - mainTop) < 2)
		return { icons, sidebarHead: center(nav.querySelector('.parasol-sidebar-head')), mainHead: center(head ?? null) }
	})
}

for (const layout of LAYOUTS)
	test(`sidebar: one icon column and a header in line with the main area's (${layout})`, async ({ page }) => {
		await page.setViewportSize({ width: 1400, height: 900 })
		await page.goto('/#/part/button')
		await page.locator('.parasol-desktop-main .parasol-list-header').first().waitFor()
		await page.evaluate((l) => (l === 'flush' ? delete document.documentElement.dataset.parasolLayout : (document.documentElement.dataset.parasolLayout = l)), layout)
		await expect.poll(async () => (await measure(page)).mainHead, { timeout: 10_000 }).not.toBeNull()
		const m = await measure(page)
		expect(m.icons.length, 'the sidebar has row icons').toBeGreaterThan(2)
		const columns = new Set(m.icons.map((i) => i.x))
		expect(columns.size, JSON.stringify(m.icons)).toBe(1)
		expect(m.sidebarHead, `sidebar head ${m.sidebarHead}, main head ${m.mainHead}`).toBe(m.mainHead)
	})
