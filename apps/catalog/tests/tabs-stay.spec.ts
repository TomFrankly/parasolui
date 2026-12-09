import { expect, test, type Page } from '@playwright/test'
import { fixmeKnown } from './fixme'
import { appPages } from './app-pages'

/**
 * Design rule 93: switching a tab (or any switcher's option) never moves the switcher. Every
 * option of every switcher on the page keeps its place while each option in turn is chosen.
 */
const GROUPS = '[role="tablist"], [role="radiogroup"], .parasol-seg'

async function places(page: Page, g: number) {
	return page.evaluate(
		([sel, g]) => {
			const group = document.querySelectorAll<HTMLElement>(sel as string)[g as number]
			if (!group) return null
			const opts = [...group.querySelectorAll<HTMLElement>('[role="tab"], [role="radio"], button')]
			return opts.map((o) => {
				const r = o.getBoundingClientRect()
				return `${(o.textContent ?? '').trim().slice(0, 12)}@${Math.round(r.left * 2) / 2},${Math.round(r.top * 2) / 2},${Math.round(r.width * 2) / 2}`
			})
		},
		[GROUPS, g] as const,
	)
}

const PAGES = [
	...(appPages.tabs ?? []),
	['the data views (Table | List | Gallery | Board)', '/#/views'],
	['the segmented control', '/#/solo/part:segmentedcontrol'],
	['tabs', '/#/solo/part:tabs'],
]

for (const [name, url] of PAGES) {
	test(`switchers stay put while switching: ${name}`, async ({ page }) => {
		// A laptop's height: a project's properties are taller than half the pane here.
		await page.setViewportSize({ width: 1500, height: 900 })
		await page.goto(url)
		await page.waitForLoadState('networkidle')
		await expect.poll(() => page.locator(GROUPS).count()).toBeGreaterThan(0)
		const count = await page.locator(GROUPS).count()
		expect(count).toBeGreaterThan(0)
		for (let g = 0; g < count; g++) {
			const group = page.locator(GROUPS).nth(g)
			if (!(await group.isVisible())) continue
			const n = await group.locator('[role="tab"], [role="radio"], button').count()
			const first = await places(page, g)
			for (let i = 0; i < n; i++) {
				const opt = page.locator(GROUPS).nth(g).locator('[role="tab"], [role="radio"], button').nth(i)
				if (!(await opt.isVisible()) || (await opt.isDisabled())) continue
				await opt.click()
				// Off the option, so its press scale (a flourish, a transform) has let go; then let what
				// the option shows draw (a tab's body, a layout) before measuring.
				await page.mouse.move(0, 0)
				await page.waitForTimeout(350)
				expect(await places(page, g), `group ${g} after choosing option ${i}`).toEqual(first)
			}
		}
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
