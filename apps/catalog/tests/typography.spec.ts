// The desktop's type and a page's room (design rules 62, 98 and 99), measured in the catalog:
// 14px rows, a page laid out like Notion's (a tenth of the pane at the sides, a 30px bold title,
// Properties at body size, rows 32 tall), headings with room above by level, and a 24px Open button.
import { expect, test, type Page } from '@playwright/test'

test.use({ viewport: { width: 1600, height: 1000 } })

const px = (v: string) => parseFloat(v)
const style = (page: Page, sel: string, prop: string) => page.locator(sel).first().evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), prop)

async function openRow(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => {
		localStorage.removeItem('parasol-catalog:views')
		localStorage.removeItem('parasol:dock:dv-item')
	})
	await page.reload()
	await expect(page.getByTestId('table')).toBeVisible()
}

test('rows read at the desktop’s body size (14), and the Open button is a 24px target', async ({ page }) => {
	await openRow(page)
	const cell = page.locator('[data-cell][data-row="f2"][data-field="feature"]')
	expect(px(await cell.evaluate((e) => getComputedStyle(e).fontSize))).toBe(14)
	await cell.hover()
	const open = cell.getByTestId('open-row')
	await expect(open).toBeVisible()
	const box = (await open.boundingBox())!
	expect(box.height).toBeGreaterThanOrEqual(24)
	expect(box.width).toBeGreaterThanOrEqual(24)
})

test('a page beside the view has a page’s room: sides, title, Properties and rows', async ({ page }) => {
	await openRow(page)
	const cell = page.locator('[data-cell][data-row="f2"][data-field="feature"]')
	await cell.hover()
	await cell.getByTestId('open-row').click()
	const pane = page.getByTestId('item-page')
	await expect(pane).toBeInViewport()

	// Title: a Heading 1, bold.
	expect(px(await style(page, '.dv-title-field', 'font-size'))).toBe(30)
	expect(Number(await style(page, '.dv-title-field', 'font-weight'))).toBeGreaterThanOrEqual(700)

	// Sides: about a tenth of the pane, never under 24.
	const scroll = (await page.locator('.dv-page .dv-scroll').first().boundingBox())!
	const title = (await page.locator('.dv-title-field').first().boundingBox())!
	const side = title.x - scroll.x
	expect(side).toBeGreaterThanOrEqual(Math.max(24, scroll.width * 0.09))

	// Properties: body size on a target at least 24 tall.
	const fold = page.getByTestId('page-properties-toggle')
	expect(px(await fold.evaluate((e) => getComputedStyle(e).fontSize))).toBe(14)
	expect((await fold.boundingBox())!.height).toBeGreaterThanOrEqual(24)

	// Property rows: a row (32) tall with 2 between, Notion's 34.
	const tops = await page.locator('.dv-props .parasol-fields dt').evaluateAll((els) => els.slice(0, 4).map((e) => e.getBoundingClientRect().top))
	expect(tops.length).toBeGreaterThanOrEqual(3)
	for (let i = 1; i < tops.length; i++) expect(tops[i] - tops[i - 1]).toBeGreaterThanOrEqual(33)
})

test('the page editor: 16 on 26, blocks 10 apart, headings with room above by level', async ({ page }) => {
	await page.goto('/#/views')
	const m = await page.evaluate(() => {
		const doc = document.createElement('div')
		doc.className = 'pm-doc parasol-desktop'
		// With the class the editor gives a block under a heading (editor/src/core/gaps.ts, `drawGaps`
		// for markup made without it): no sibling rule keys that gap, as one restyles the whole page on Enter.
		doc.innerHTML = '<p>One</p><p>Two</p><h1>H1</h1><p class="pm-after-heading">Under</p><h2>H2</h2><h3>H3</h3><p class="pm-after-heading">Under</p>'
		document.body.append(doc)
		const [p1, p2, h1, u1, h2, h3] = [...doc.children].map((e) => getComputedStyle(e))
		const out = {
			size: p1.fontSize,
			line: p1.lineHeight,
			gap: p2.marginTop,
			h1: h1.marginTop,
			under: u1.marginTop,
			h2: h2.marginTop,
			h3AfterH2: h3.marginTop,
		}
		doc.remove()
		return out
	})
	expect(m).toEqual({ size: '16px', line: '26px', gap: '10px', h1: '40px', under: '10px', h2: '32px', h3AfterH2: '24px' })
})

test('rule 101: every control in the view toolbar is one height, and search eases open from the magnifier to a bare field', async ({ page }) => {
	await page.goto('/#/views')
	const bar = page.getByTestId('toolbar')
	await expect(bar).toBeVisible()
	const boxes = () =>
		bar.evaluate((tb) => {
			const r = tb.getBoundingClientRect()
			return [...tb.querySelectorAll('button, .parasol-search, [role=radio]')]
				.filter((e) => (e as HTMLElement).offsetParent && !e.closest('.parasol-search-clear') && !e.matches('.parasol-search-clear'))
				.map((e) => {
					const b = e.getBoundingClientRect()
					return { name: e.getAttribute('aria-label') || e.textContent?.trim(), h: Math.round(b.height), top: Math.round(b.top - r.top) }
				})
		})
	const check = async () => {
		const all = await boxes()
		expect(new Set(all.map((b) => b.h)), JSON.stringify(all)).toEqual(new Set([28]))
		expect(new Set(all.map((b) => b.top)).size, JSON.stringify(all)).toBe(1)
	}
	await check()
	// At rest search is only the magnifier, the same box as the icon buttons.
	await expect(page.getByRole('searchbox', { name: 'Search this view' })).toHaveCount(0)
	await page.getByTestId('search-button').click()
	const field = page.getByRole('searchbox', { name: 'Search this view' })
	await expect(field).toBeFocused()
	// Bare: no fill around the open field.
	expect(await style(page, '.dv-toolbar .parasol-search', 'background-color')).toBe('rgba(0, 0, 0, 0)')
	await check()
	await page.keyboard.press('Escape')
	await expect(field).toHaveCount(0)
	await expect(page.getByTestId('search-button')).toBeFocused()
})

// An empty property's "Empty" was the labels' color, so a blank read as data. It is the placeholder
// (subtle) role, a step quieter than the labels.
test('an empty property reads quieter than the labels', async ({ page }) => {
	await page.goto('/#/solo/part:detailfields')
	const empty = page.locator('.parasol-fields-empty').first()
	await expect(empty).toBeVisible()
	const label = await page.locator('.parasol-fields dt').first().evaluate((e) => getComputedStyle(e).color)
	const color = await empty.evaluate((e) => getComputedStyle(e).color)
	expect(color).not.toBe(label)
	const subtle = await page.evaluate(() => {
		const probe = document.createElement('span')
		probe.style.color = 'var(--subtle-foreground)'
		document.body.append(probe)
		const c = getComputedStyle(probe).color
		probe.remove()
		return c
	})
	expect(color).toBe(subtle)
})
