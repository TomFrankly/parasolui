import { expect, test, type Page } from '@playwright/test'
import { appPages } from './app-pages'

/**
 * Design rule 90: panes side by side have top bars of one height, so the line under them runs
 * straight across the window. A top bar is anything at the top of a pane with a line under it
 * (or one of the kit's pane heads); every one on the page must end at the same y.
 */
async function bars(page: Page) {
	return page.evaluate(() => {
		// The kit's pane tops, which draw their line with a shadow or a child rather than a border.
		const HEADS = '.parasol-sidebar-head, .parasol-list-header, .parasol-detail-bar, .parasol-page-header, [data-pane-head]'
		const out: { what: string; left: number; bottom: number }[] = []
		const shell = document.querySelector('.parasol-desktop') ?? document.body
		const top = shell.getBoundingClientRect().top
		for (const el of document.querySelectorAll<HTMLElement>('body *')) {
			const r = el.getBoundingClientRect()
			if (Math.abs(r.top - top) > 1 || r.height < 24 || r.height > 100 || r.width < 120) continue
			const cs = getComputedStyle(el)
			const ruled = parseFloat(cs.borderBottomWidth) > 0 && cs.borderBottomStyle !== 'none'
			if (!ruled && !el.matches(HEADS)) continue
			if (cs.visibility === 'hidden' || el.closest('[aria-hidden="true"], [inert]')) continue
			out.push({ what: `${el.tagName.toLowerCase()}.${String(el.className).split(' ').filter((c) => !c.startsWith('s-'))[0] ?? ''}`, left: Math.round(r.left), bottom: Math.round(r.bottom * 2) / 2 })
		}
		return out
	})
}

const PAGES = [
	...(appPages.paneHeads ?? []),
	['a part beside the list', '/#/part/button'],
	['a foundation page', '/#/colour'],
	['the data views', '/#/views'],
] as const

for (const [name, url] of PAGES) {
	test(`pane top bars line up: ${name}`, async ({ page }) => {
		await page.setViewportSize({ width: 1500, height: 900 })
		await page.goto(url)
		await page.locator('.parasol-sidebar-head').first().waitFor()
		// Every pane has drawn its bar (a busy machine draws the open page a moment after the list).
		await expect.poll(async () => (await bars(page)).length, { timeout: 10_000 }).toBeGreaterThan(1)
		await page.waitForLoadState('networkidle')
		const found = await bars(page)
		const bottoms = new Set(found.map((b) => b.bottom))
		expect(bottoms.size, JSON.stringify(found)).toBe(1)
	})
}

// Rule 90's bottom bars: panes' footers and status bars side by side share one top line.
test('pane bottom bars line up: PaneFoot beside PaneFoot', async ({ page }) => {
	await page.goto('/#/solo/part:panefoot')
	const feet = page.locator('[data-pane-foot]')
	await expect(feet).toHaveCount(2)
	const boxes = await feet.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top, height: r.height } }))
	expect(boxes[0].top).toBe(boxes[1].top)
	expect(boxes[0].height).toBe(boxes[1].height)
	// The one pane foot height, whatever the bar holds.
	const want = await page.evaluate(() => {
		const probe = document.createElement('div')
		probe.style.height = 'var(--parasol-pane-foot-h)'
		document.querySelector('[data-pane-foot]')!.parentElement!.append(probe)
		const h = probe.getBoundingClientRect().height
		probe.remove()
		return h
	})
	expect(boxes[0].height).toBe(want)
})
