/**
 * A view's search is marked where its items show it, in every layout: a title, a tag, a choice and
 * a number, never a table row's number. The marks are the page's `parasol-search-match` highlight.
 */
import { expect, test, type Page } from '@playwright/test'

/** The text of each marked range, and which row it's in. */
const marks = (page: Page) =>
	page.evaluate(() => {
		const h = (CSS as unknown as { highlights: Map<string, Set<AbstractRange>> }).highlights.get('parasol-search-match')
		return h ? [...h].map((r) => ({ text: (r.startContainer.nodeValue ?? '').slice(r.startOffset, r.endOffset), row: (r.startContainer.parentElement?.closest('[data-row-id]') as HTMLElement | null)?.dataset.rowId ?? '', open: !!r.startContainer.parentElement?.closest('[data-testid=open-row], [data-testid=open-item]') })) : []
	})

for (const kind of ['table', 'list', 'gallery', 'board']) {
	test(`${kind}: typing a search marks it in the items' titles, tags, choices and numbers`, async ({ page }) => {
		await page.goto(`/#/perf?rows=200&kind=${kind}`)
		await expect(page.locator('[data-row-id]').first()).toBeVisible()
		await page.getByRole('button', { name: 'Search this view' }).click()
		await page.getByRole('searchbox').pressSequentially('14')
		// The century choice (1400s) of every row, numbers such as 148, Work 14's title and No.
		await expect.poll(async () => (await marks(page)).length).toBeGreaterThan(2)
		const all = await marks(page)
		expect(all.every((m) => m.text === '14' && m.row)).toBe(true)
		// Tinted: the rule that draws it is on the items, so the marked text's own element takes it.
		const tint = await page.evaluate(() => {
			const r = [...(CSS as unknown as { highlights: Map<string, Set<AbstractRange>> }).highlights.get('parasol-search-match')!][0]
			return getComputedStyle(r.startContainer.parentElement!, '::highlight(parasol-search-match)').backgroundColor
		})
		expect(tint).not.toMatch(/^(rgba\(0, 0, 0, 0\)|transparent)$/)
		// A table row's number (its gutter) isn't the row's text.
		const gutter = page.locator('[data-row-id="p14"] .dv-gutter')
		if (await gutter.count()) expect(await gutter.evaluate((g) => g.hasAttribute('data-search-skip'))).toBe(true)

		await page.getByRole('searchbox').fill('silver')
		await expect.poll(async () => (await marks(page)).map((m) => m.text.toLowerCase())).toContain('silver')
		// The title's Open button isn't the row's text: "o" is marked in "Work", never in "Open".
		await page.getByRole('searchbox').fill('o')
		await expect.poll(async () => (await marks(page)).length).toBeGreaterThan(0)
		expect((await marks(page)).filter((m) => m.open)).toEqual([])
		if (kind === 'table') expect(await page.locator('[data-testid=open-row]').count()).toBeGreaterThan(0)
		await page.getByRole('searchbox').fill('')
		await expect.poll(async () => (await marks(page)).length).toBe(0)
	})
}
