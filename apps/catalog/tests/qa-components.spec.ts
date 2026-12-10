import { expect, test, type Page } from '@playwright/test'

// Regressions from the 2026-11-19 QA pass on DropdownMenu, Combobox, SegmentedControl and TagPicker.

const active = (page: Page) =>
	page.evaluate(() => {
		const el = document.activeElement as HTMLElement | null
		return { tag: el?.tagName ?? '', role: el?.getAttribute('role') ?? '', text: el?.textContent?.trim() ?? '', label: el?.getAttribute('aria-label') ?? '', placeholder: el?.getAttribute('placeholder') ?? '' }
	})

test.describe('TagPicker', () => {
	test('Tab leaves the field instead of being caught', async ({ page }) => {
		await page.goto('/#/solo/part:tagpicker')
		const field = page.getByRole('combobox').first()
		await field.click()
		await page.keyboard.press('Tab')
		expect((await active(page)).tag).not.toBe('INPUT')
	})

	test('a click on a row keeps focus in the field, and Add clears it', async ({ page }) => {
		await page.goto('/#/solo/part:tagpicker')
		const field = page.getByRole('combobox').first()
		await field.click()
		await page.getByRole('option', { name: /Bug/ }).click()
		await expect(field).toBeFocused()
		await field.fill('Zebra')
		await page.getByRole('option', { name: /Zebra/ }).click()
		await expect(field).toHaveValue('')
		await expect(field).toBeFocused()
	})

	test('↑ from the first row wraps to the last', async ({ page }) => {
		await page.goto('/#/solo/part:tagpicker')
		const field = page.getByRole('combobox').first()
		await field.click()
		await page.keyboard.press('ArrowUp')
		const id = await field.getAttribute('aria-activedescendant')
		const last = await page.getByRole('option').last().getAttribute('id')
		expect(id).toBe(last)
	})
})

test.describe('Combobox', () => {
	test('a press on a heading or a disabled row keeps focus in the search field', async ({ page }) => {
		await page.goto('/#/solo/part:combobox')
		await page.getByRole('button', { name: /Owner/ }).click()
		const search = page.getByPlaceholder('Search people')
		await expect(search).toBeFocused()
		await page.getByText('Guests', { exact: true }).click()
		await expect(search).toBeFocused()
		await page.getByRole('option', { name: /Emi Sato/ }).click({ force: true })
		await expect(search).toBeFocused()
	})

	test('Tab closes the list and moves on from the trigger', async ({ page }) => {
		await page.goto('/#/solo/part:combobox')
		const owner = page.getByRole('button', { name: /Owner/ })
		await owner.click()
		await expect(page.getByPlaceholder('Search people')).toBeFocused()
		await page.keyboard.press('Tab')
		await expect(page.getByRole('listbox')).toHaveCount(0)
		await expect(page.getByRole('button', { name: /Labels/ })).toBeFocused()
	})

	test('⇧Tab closes the list and moves back from the trigger', async ({ page }) => {
		await page.goto('/#/solo/part:combobox')
		await page.getByRole('button', { name: /Labels/ }).click()
		await page.keyboard.press('Shift+Tab')
		await expect(page.getByRole('listbox')).toHaveCount(0)
		await expect(page.getByRole('button', { name: /Owner/ })).toBeFocused()
	})
})

test.describe('DropdownMenu', () => {
	const open = async (page: Page, theme = '') => {
		await page.goto(`/#/solo/part:dropdownmenu${theme ? `?theme=${theme}` : ''}`)
		await page.getByRole('button', { name: 'Flow' }).click()
		await expect(page.getByRole('menu')).toBeVisible()
	}

	test('separators show in dark', async ({ page }) => {
		await open(page, 'dark')
		const [line, bg] = await page.evaluate(() => {
			const sep = document.querySelector('[data-slot="dropdown-menu-separator"]')!
			const menu = document.querySelector('[data-slot="dropdown-menu-content"]')!
			return [getComputedStyle(sep).backgroundColor, getComputedStyle(menu).backgroundColor]
		})
		expect(line).not.toMatch(/\/ 0\.1\)|, 0\.1\)/)
		expect(line).not.toBe(bg)
	})

	test('Tab closes the menu and moves on; ⇧Tab moves back', async ({ page }) => {
		await page.goto('/#/solo/part:dropdownmenu')
		await expect(page.getByRole('button', { name: 'Flow' })).toBeVisible()
		// The example has one button; give Tab somewhere to go on either side of it.
		await page.evaluate(() => {
			const flow = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Flow'))!
			const mk = (name: string) => Object.assign(document.createElement('button'), { textContent: name })
			flow.before(mk('Before'))
			flow.after(mk('After'))
		})
		const flow = page.getByRole('button', { name: 'Flow' })
		await flow.click()
		await page.keyboard.press('ArrowDown')
		await page.keyboard.press('Tab')
		await expect(page.getByRole('menu')).toHaveCount(0)
		await expect(page.getByRole('button', { name: 'After' })).toBeFocused()
		await flow.click()
		await expect(page.locator('[role=menu]:focus-within')).toHaveCount(1)
		await page.keyboard.press('Shift+Tab')
		await expect(page.getByRole('menu')).toHaveCount(0)
		await expect(page.getByRole('button', { name: 'Before' })).toBeFocused()
	})

	test('the picked radio row shows a check, as macOS menus do', async ({ page }) => {
		await open(page)
		const date = page.getByRole('menuitemradio', { name: 'Date' })
		await expect(date.locator('[data-slot="dropdown-menu-radio-item-indicator"] svg')).toHaveCount(1)
	})

	test('a group heading lines up with the rows', async ({ page }) => {
		await open(page)
		const x = await page.evaluate(() => {
			const text = (el: Element) => {
				const r = document.createRange()
				r.selectNodeContents(el)
				return r.getBoundingClientRect().left
			}
			const head = document.querySelector('[data-slot="dropdown-menu-group-heading"]')!
			const row = [...document.querySelectorAll('[role="menuitemradio"]')].find((e) => e.textContent?.includes('Title'))!
			const label = [...row.childNodes].find((n) => n.nodeType === 3 && n.textContent!.trim())!
			const r = document.createRange()
			r.selectNodeContents(label)
			return [text(head), r.getBoundingClientRect().left]
		})
		expect(Math.abs(x[0] - x[1])).toBeLessThan(1)
	})

	test('a menu keeps a gap from the edge of the window', async ({ page }) => {
		await page.setViewportSize({ width: 420, height: 260 })
		await open(page)
		const box = (await page.getByRole('menu').boundingBox())!
		expect(box.y + box.height).toBeLessThanOrEqual(260 - 8 + 0.5)
	})
})

/** The gaps between a list's box and its first and last drawn rows, and the list's own padding, px. */
const listGaps = (page: Page) =>
	page.getByTestId('solo').getByRole('listbox').first().evaluate((list) => {
		const box = list.getBoundingClientRect()
		const rows = list.querySelectorAll('[role="option"]')
		const first = rows[0].getBoundingClientRect()
		const last = rows[rows.length - 1].getBoundingClientRect()
		return {
			pad: parseFloat(getComputedStyle(list).paddingTop),
			above: first.top - box.top,
			below: box.bottom - last.bottom,
			atEnd: Math.abs(list.scrollHeight - list.clientHeight - list.scrollTop) < 1,
			lastRow: Number(rows[rows.length - 1].getAttribute('aria-posinset')),
			count: Number(rows[0].getAttribute('aria-setsize')),
		}
	})

test.describe('Sidebar', () => {
	test('collapsing inside an offset contain: strict box draws its closing copy over the sidebar', async ({ page }) => {
		await page.goto('/#/solo/part:sidebar')
		const nav = page.getByRole('navigation', { name: 'Example sidebar' })
		await nav.waitFor()
		const { open, ghost } = await nav.evaluate(async (el) => {
			// An embedder's box: offset on the page and a containing block for fixed elements.
			const box = el.parentElement!
			const r = box.getBoundingClientRect()
			Object.assign(box.style, { contain: 'strict', width: `${r.width}px`, height: `${r.height}px`, marginLeft: '120px', marginTop: '80px' })
			const open = el.getBoundingClientRect().toJSON()
			const seen = new Promise<DOMRect>((resolve) => {
				new MutationObserver((records, mo) => {
					for (const node of records.flatMap((m) => [...m.addedNodes])) {
						if (node instanceof HTMLElement && node.matches('.parasol-sidebar[inert]')) {
							mo.disconnect()
							resolve(node.getBoundingClientRect())
						}
					}
				}).observe(box, { childList: true })
			})
			el.querySelector<HTMLElement>('.parasol-sidebar-toggle')!.click()
			return { open, ghost: (await seen).toJSON() }
		})
		for (const k of ['left', 'top', 'width', 'height'] as const) expect(ghost[k]).toBeCloseTo(open[k], 0)
	})
})

test.describe('DesktopShell', () => {
	test('a tooltip in a shell partway down a clipped page stays inside the shell', async ({ page }) => {
		await page.goto('/#/solo/part:sidebar')
		const nav = page.getByRole('navigation', { name: 'Example sidebar' })
		await nav.waitFor()
		// Room above the shell in the window, none inside it: the tooltip has to flip below.
		await nav.evaluate((el) => {
			const shell = el.closest<HTMLElement>('[data-parasol-desktop-shell]')!
			const box = shell.parentElement!
			box.style.overflow = 'hidden'
			box.style.marginTop = `${Math.max(0, 80 - shell.getBoundingClientRect().top)}px`
		})
		// Collapsed, so its button has a tooltip (an expanded button's tooltip waits for it to close).
		const toggle = nav.locator('.parasol-sidebar-toggle')
		await toggle.click()
		await expect(toggle).toHaveAttribute('aria-expanded', 'false')
		await page.mouse.move(0, 0)
		await toggle.hover()
		const tip = page.locator('[data-parasol-tooltip]')
		await expect(tip).toBeVisible()
		const shell = await nav.evaluate((el) => el.closest('[data-parasol-desktop-shell]')!.getBoundingClientRect().toJSON())
		const box = (await tip.boundingBox())!
		expect(box.y).toBeGreaterThanOrEqual(shell.top - 0.5)
		expect(box.y + box.height).toBeLessThanOrEqual(shell.bottom + 0.5)
	})
})

test.describe('ListPane', () => {
	test('a sidebar starts its rows on the same step as a list column beside it', async ({ page }) => {
		await page.goto('/#/part/button')
		await page.locator('.parasol-sidebar-body').first().waitFor()
		await page.locator('.parasol-list').first().waitFor()
		const [sidebar, list] = await page.evaluate(() => ['.parasol-sidebar-body', '.parasol-list'].map((s) => getComputedStyle(document.querySelector(s)!).paddingTop))
		expect(parseFloat(list)).toBeGreaterThan(0)
		expect(sidebar).toBe(list)
	})
	test('a list under a header keeps a space above its first row', async ({ page }) => {
		await page.goto('/#/solo/part:listheader')
		const gaps = await listGaps(page)
		expect(gaps.pad).toBeGreaterThan(0)
		expect(gaps.above).toBeGreaterThanOrEqual(gaps.pad - 0.5)
	})
	test('a search field over a list is as far from the first row as from the top of its row', async ({ page }) => {
		await page.goto('/#/solo/part:listpane')
		const solo = page.getByTestId('solo')
		await solo.getByRole('option').first().waitFor()
		const { gap, above } = await solo.evaluate((root) => {
			const row = root.querySelector('.parasol-search-row')!
			const field = row.querySelector('.parasol-search')!.getBoundingClientRect()
			const first = root.querySelector('[role="option"]')!.getBoundingClientRect()
			return { gap: first.top - field.bottom, above: field.top - row.getBoundingClientRect().top }
		})
		expect(gap).toBeCloseTo(above, 0)
	})
	test('End scrolls a windowed list to its last row and the space below it; Home back to the first', async ({ page }) => {
		await page.goto('/#/solo/part:listpane')
		const list = page.getByTestId('solo').getByRole('listbox').first()
		await list.focus()
		await page.keyboard.press('End')
		await expect.poll(async () => (await listGaps(page)).atEnd).toBe(true)
		const end = await listGaps(page)
		expect(end.lastRow).toBe(end.count)
		expect(end.below).toBeGreaterThanOrEqual(end.pad - 0.5)
		expect(end.below).toBeLessThanOrEqual(end.pad + 0.5)
		await page.keyboard.press('Home')
		await expect.poll(async () => (await listGaps(page)).above).toBeGreaterThanOrEqual(end.pad - 0.5)
	})
})

test('a data view row menu shows its shortcuts as key caps', async ({ page }) => {
	await page.goto('/#/views')
	await page.locator('.parasol-desktop').getByText('All features', { exact: true }).first().click()
	await page.locator('[data-row-id]').nth(1).click({ button: 'right', position: { x: 300, y: 10 } })
	const rename = page.getByTestId('menu-rename').locator('[data-slot="dropdown-menu-shortcut"]')
	await expect(rename.locator('[data-shortcut-keys]')).toHaveCount(1)
})

test.describe('Catalog', () => {
	test('⌘K finds parts by name and opens them', async ({ page }) => {
		await page.goto('/#/all')
		await expect(page.getByRole('option').first()).toBeVisible()
		await page.keyboard.press('ControlOrMeta+k')
		const field = page.getByPlaceholder('Search commands, parts, rules and tokens')
		await expect(field).toBeFocused()
		await field.pressSequentially('segmented')
		const row = page.getByRole('option', { name: /SegmentedControl/ })
		await expect(row.first()).toBeVisible()
		await page.keyboard.press('Enter')
		await expect(page).toHaveURL(/part:segmentedcontrol/)
	})

	test('a parts search puts the part named for it first', async ({ page }) => {
		await page.goto('/#/part')
		await page.getByPlaceholder(/Search|Find/).first().fill('segmented')
		await expect(page.locator('[role="option"]').first()).toContainText('SegmentedControl')
	})

	test('an entry summary shows code, not backticks', async ({ page }) => {
		await page.goto('/#/part/part:segmentedcontrol')
		const summary = page.locator('.parasol-prose').filter({ hasText: 'smallest form' }).first()
		await expect(summary.locator('code', { hasText: 'collapsed' })).toHaveCount(1)
		await expect(summary).not.toContainText('`')
	})
})

test('Combobox: a click on a field label goes to its button', async ({ page }) => {
	await page.goto('/#/solo/part:combobox')
	await page.getByText('Owner', { exact: true }).click()
	await expect(page.getByPlaceholder('Search people')).toBeFocused()
})
