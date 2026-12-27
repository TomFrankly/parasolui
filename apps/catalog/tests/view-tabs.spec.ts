// The view toolbar's tabs: a hidden view picked from "N more" takes the last tab's place (rule 105),
// a view keeps its name when its layout changes (rule 100), and switching views keeps the open page
// (rule 104).
import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'
import { pickLayout } from './views-helpers'

async function fresh(page: Page) {
	await page.goto('/#/views')
	await page.evaluate(() => {
		localStorage.removeItem('parasol-catalog:views')
		localStorage.removeItem('parasol:dock:dv-item')
	})
	await page.reload()
	await page.locator('.parasol-desktop').getByText('All features', { exact: true }).first().click()
}

const tabs = (page: Page) => page.getByTestId('view-tabs').getByRole('tab')
const names = async (page: Page) => (await tabs(page).allTextContents()).map((t) => t.trim())

test('tabs that don’t fit fold into “N more”; a view picked there takes the last tab’s place (rule 105)', async ({ page }) => {
	await fresh(page)
	const host = page.getByTestId('view-host')
	await host.evaluate((el) => ((el as HTMLElement).style.cssText = 'flex: none; width: 760px'))
	const more = page.getByTestId('view-tabs-more')
	await expect(more).toBeVisible()
	const before = await names(page)
	expect(before.length).toBeGreaterThan(0)
	await more.click()
	const items = page.getByRole('menuitem')
	const pickedName = (await items.last().textContent())!.trim()
	await items.last().click()
	await expect(tabs(page).last()).toHaveText(pickedName)
	await expect(tabs(page).last()).toHaveAttribute('aria-selected', 'true')
	// The one it replaced is in the menu now; the tabs before it didn't move (a wider name can push
	// one more into the menu).
	const after = await names(page)
	expect(after.slice(0, -1)).toEqual(before.slice(0, after.length - 1))
	await more.click()
	await expect(page.getByRole('menuitem', { name: before.at(-1)! })).toBeVisible()
	await page.keyboard.press('Escape')
	// Picking a tab that shows keeps the swapped-in one where it is (its view's bar may fit more tabs after it).
	await tabs(page).first().click()
	await expect(tabs(page).nth(after.length - 1)).toHaveText(pickedName)
	// Wide again, every view is a tab and nothing is in a menu.
	await host.evaluate((el) => ((el as HTMLElement).style.cssText = ''))
	await expect(more).toHaveCount(0)
})

test('+ names a new view after its layout, and the name stays when the layout changes (rule 100)', async ({ page }) => {
	await fresh(page)
	await page.getByTestId('view-add').click()
	await page.getByRole('menuitem', { name: 'Gallery' }).click()
	await expect(tabs(page).filter({ hasText: 'Gallery' })).toHaveAttribute('aria-selected', 'true')
	await pickLayout(page, 'Board')
	await expect(page.getByRole('tab', { name: 'Gallery', selected: true })).toBeVisible()
	// Any other name stays too.
	await page.getByRole('tab', { name: 'Feature list' }).click()
	await pickLayout(page, 'Table')
	await expect(page.getByRole('tab', { name: 'Feature list', selected: true })).toBeVisible()
})

test('switching views keeps the open page (rule 104)', async ({ page }) => {
	await fresh(page)
	await page.getByRole('tab', { name: 'Feature list' }).click()
	await page.getByTestId('list-item').nth(2).dblclick({ position: { x: 300, y: 30 } })
	const title = page.getByTestId('page-title')
	await expect(title).toHaveValue('Fill handle stretches the selection')
	const url = page.url()
	// From the sidebar: with the page open the bar is narrower, and Pictures may be in "N more".
	await page.locator('.parasol-desktop').getByText('Pictures', { exact: true }).first().click()
	await expect(page.getByTestId('card').first()).toBeVisible()
	await expect(page.getByTestId('item-page')).toBeInViewport()
	await expect(title).toHaveValue('Fill handle stretches the selection')
	expect(page.url().split('/').at(-1)).toBe(url.split('/').at(-1))
	// The page's arrows step through the new view's rows.
	await page.getByTestId('page-next').click()
	await expect(title).not.toHaveValue('Fill handle stretches the selection')
})

test('each view is where it was left when it’s come back to, from the first frame painted', async ({ page }) => {
	test.setTimeout(90_000)
	// Items rise a few px into place as a list opens, unless motion is reduced: it's where they're laid out that counts.
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await page.setViewportSize({ width: 1280, height: 480 })
	await fresh(page)
	const open = (name: string) => page.evaluate((name) => [...document.querySelectorAll<HTMLElement>('[data-testid="view-tabs"] [role="tab"]')].find((t) => t.textContent!.trim() === name)!.click(), name)
	/** For each thing that scrolls in the view: the first item under its header, and how far below its top that is. In each of the next `frames` painted. */
	const places = (frames: number, name?: string) =>
		page.evaluate(
			async ([frames, name]) => {
				const look = () =>
					[...document.querySelectorAll<HTMLElement>('.dv-layouts *')]
						.filter((e) => e.scrollTop || e.scrollLeft)
						.map((sc) => {
							const top = sc.getBoundingClientRect().top
							const under = sc.querySelector('.dv-headrow')?.getBoundingClientRect().bottom ?? top
							const first = [...sc.querySelectorAll<HTMLElement>('[data-row-id], [data-day]')].find((e) => e.getBoundingClientRect().bottom > under + 1)
							return { what: `${sc.classList[0]} at ${first?.dataset.rowId ?? first?.dataset.day}`, x: sc.scrollLeft, y: first ? first.getBoundingClientRect().top - top : -sc.scrollTop }
						})
				if (name) [...document.querySelectorAll<HTMLElement>('[data-testid="view-tabs"] [role="tab"]')].find((t) => t.textContent!.trim() === name)!.click()
				const seen = []
				const channel = new MessageChannel()
				// Read once a frame is laid out, not before it (what's drawn then can still move).
				const painted = () => new Promise((r) => requestAnimationFrame(() => ((channel.port1.onmessage = r), channel.port2.postMessage(0))))
				for (let i = 0; i < (frames as number); i++) {
					await painted()
					seen.push(look())
				}
				return seen
			},
			[frames, name] as const,
		)
	type Place = Awaited<ReturnType<typeof places>>[number]
	/** The same items at the top, within a px: a scroll position rounds to the screen's own. */
	const same = (a: Place, b: Place) => a.length === b.length && a.every((p, i) => p.what === b[i].what && Math.abs(p.x - b[i].x) <= 1 && Math.abs(p.y - b[i].y) <= 1)
	const still = async () => {
		let now: Place = []
		await expect.poll(async () => { const seen = await places(6); now = seen[5]; return seen.every((p) => same(p, now)) }).toBe(true)
		return now
	}
	await expect(page.locator('.dv-layouts [data-row-id]').first()).toBeVisible()
	const views = (await names(page)).filter((n) => !/more$/.test(n))
	expect(views.length).toBeGreaterThan(3)
	let scrolled = 0
	for (const [i, name] of views.entries()) {
		// The one showing opens its menu.
		if (i) await open(name)
		await expect(page.locator('.dv-layouts [data-row-id]').first()).toBeVisible()
		await still()
		await page.evaluate(() => {
			for (const e of document.querySelectorAll<HTMLElement>('.dv-layouts *')) if (/auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = Math.round((e.scrollHeight - e.clientHeight) * 0.6)
		})
		const left = await still()
		if (left.length) scrolled++
		await open(views[(i + 1) % views.length])
		await still()
		const moved = (await places(20, name)).flatMap((p, frame) => (same(p, left) ? [] : [{ frame, is: p, was: left }]))
		expect(moved, name).toEqual([])
	}
	expect(scrolled).toBeGreaterThan(3)
	expect(await page.evaluate(() => document.querySelector('.dv-layouts')!.contains(document.activeElement)), 'takes focus').toBe(false)
})

test('an empty list’s Add row is round like an item, with no rule under it', async ({ page }) => {
	await page.goto('/#/perf?rows=0')
	await pickLayout(page, 'List')
	const add = page.getByRole('button', { name: 'Add row' })
	await expect(add).toBeVisible()
	const s = await add.evaluate((el) => ({ radius: getComputedStyle(el).borderTopLeftRadius, line: getComputedStyle(el).borderBottomColor }))
	expect(parseFloat(s.radius)).toBeGreaterThan(0)
	expect(s.line).toBe('rgba(0, 0, 0, 0)')
})

test("rule 104's example: the Do side keeps the page open across views; the Don't one closes it", async ({ page }) => {
	await page.goto('/#/solo/rule:104')
	for (const side of ['dont', 'ok'] as const) {
		const app = page.getByTestId(`rule104-${side}`)
		await app.getByRole('button', { name: 'Gallery' }).click()
		await expect(page.getByTestId(`rule104-${side}-page`)).toHaveCount(side === 'ok' ? 1 : 0)
	}
})

test("rule 105's example: Do swaps the pick into the last tab; Don't leaves no tab selected", async ({ page }) => {
	await page.goto('/#/solo/rule:105')
	for (const side of ['dont', 'ok'] as const) {
		const bar = page.getByTestId(`rule105-${side}`)
		await page.getByTestId(`rule105-${side}-more`).click()
		// The overflow menu's rows pick one view, so they're radio rows.
		await page.getByRole('menuitemradio', { name: 'Board' }).click()
		const pressed = bar.getByRole('button', { pressed: true })
		if (side === 'ok') await expect(pressed).toHaveText('Board')
		else await expect(pressed).toHaveCount(0)
	}
})

markKnown()

test('Edit view in a view’s menu opens Customize view on its first page', async ({ page }) => {
	await fresh(page)
	await expect(page.getByTestId('settings-panel')).toHaveCount(0)
	// The view showing opens its menu from its tab.
	const tab = tabs(page).filter({ hasText: 'All features' })
	await expect(tab).toHaveAttribute('aria-selected', 'true')
	await tab.click({ button: 'right' })
	const edit = page.getByRole('menuitem', { name: 'Edit view' })
	await expect(page.getByRole('menuitem').first()).toHaveText('Edit view')
	await edit.click()
	await expect(page.getByTestId('settings-panel')).toBeVisible()
	// Focus goes to the name, with the caret in it: Rename is the item that selects it.
	const name = page.getByTestId('settings-name')
	await expect(name).toBeFocused()
	expect(await name.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe(0)
})
