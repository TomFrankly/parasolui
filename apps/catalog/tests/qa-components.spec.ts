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

	test('a group heading lines up with the rows’ leading edge', async ({ page }) => {
		await open(page)
		const x = await page.evaluate(() => {
			const text = (el: Element | Node) => {
				const r = document.createRange()
				r.selectNodeContents(el)
				return r.getBoundingClientRect().left
			}
			const head = document.querySelector('[data-slot="dropdown-menu-group-heading"]')!
			const menu = head.closest('[role="menu"]')!
			// The rows' leading edge: where a leading icon starts, else where a row's text starts.
			const icon = menu.querySelector('.parasol-menu-row > svg:first-child:not([data-menu-trailing])')
			const row = [...menu.querySelectorAll('[role="menuitemradio"]')].find((e) => e.textContent?.includes('Title'))!
			const label = [...row.childNodes].find((n) => n.nodeType === 3 && n.textContent!.trim())!
			return [text(head), icon ? icon.getBoundingClientRect().left : text(label)]
		})
		expect(Math.abs(x[0] - x[1])).toBeLessThan(1)
	})

	test('a row whose name wraps keeps its icon and check on the first line', async ({ page }) => {
		await open(page)
		const tops = await page.evaluate(() => {
			const menu = document.querySelector('[role="menu"]') as HTMLElement
			menu.style.maxWidth = '160px'
			const row = [...menu.querySelectorAll('[role="menuitemradio"]')].find((e) => e.textContent?.includes('Date'))!
			const label = [...row.childNodes].find((n) => n.nodeType === 3 && n.textContent!.trim())!
			label.textContent = 'Date the capture was first saved'
			const r = document.createRange()
			r.selectNodeContents(label)
			const lines = r.getClientRects()
			const first = lines[0]
			const mid = (el: Element) => { const b = el.getBoundingClientRect(); return (b.top + b.bottom) / 2 }
			const check = row.querySelector('[data-slot="dropdown-menu-radio-item-indicator"] svg')!
			const icon = menu.querySelector('.parasol-menu-row > svg:first-child:not([data-menu-trailing])')
			return { lines: new Set([...lines].map((l) => Math.round(l.top))).size, line: (first.top + first.bottom) / 2, check: mid(check), icon: icon ? mid(icon) : null }
		})
		expect(tops.lines).toBeGreaterThan(1)
		expect(Math.abs(tops.check - tops.line)).toBeLessThan(2)
	})

	/** Each row's and heading's text start (px from the menu), its height and its corner radius. */
	const rowShapes = async (page: Page) => {
		const surface = page.getByRole('menu')
		await surface.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
		return surface.evaluate((menu) => {
			const left = menu.getBoundingClientRect().left
			const textX = (el: Element) => {
				const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
				for (let n = walk.nextNode(); n; n = walk.nextNode()) {
					if (!n.textContent!.trim() || n.parentElement!.closest('[data-slot$="shortcut"], [data-slot$="-value"], [data-menu-icon]')) continue
					const r = document.createRange()
					r.selectNodeContents(n)
					return Math.round(r.getBoundingClientRect().left - left)
				}
				return NaN
			}
			const s = getComputedStyle(menu)
			return {
				radius: parseFloat(s.borderTopLeftRadius),
				inset: parseFloat(s.paddingLeft),
				rows: [...menu.querySelectorAll('[role^="menuitem"], [data-slot$="group-heading"], [data-slot="dropdown-menu-label"]')].map((el) => ({
					name: el.textContent!.trim(),
					x: textX(el),
					h: (el as HTMLElement).offsetHeight,
					radius: parseFloat(getComputedStyle(el).borderTopLeftRadius),
					row: el.getAttribute('role')?.startsWith('menuitem') ?? false,
				})),
			}
		})
	}

	test('a menu with a leading icon on any row starts every row in one text column, its headings at the leading edge', async ({ page }) => {
		await page.goto('/#/solo/part:dropdownmenu')
		// Workspace's radio rows start with an avatar marked data-menu-icon, after the radio's indicator.
		for (const name of ['Flow', 'Caption options', 'Workspace']) {
			await page.getByRole('button', { name }).click()
			const { rows } = await rowShapes(page)
			const said = `${name}: ${rows.map((r) => `${r.name} ${r.x}`).join(', ')}`
			const items = rows.filter((r) => r.row)
			expect(new Set(items.map((r) => r.x)).size, said).toBe(1)
			// A heading starts where a row's icon does, left of the text column.
			for (const h of rows.filter((r) => !r.row)) expect(h.x, said).toBeLessThan(items[0]!.x)
			await page.keyboard.press('Escape')
			await expect(page.getByRole('menu')).toHaveCount(0)
		}
		// A menu with no icons keeps the normal start: a submenu's chevron isn't a leading icon.
		await page.getByRole('button', { name: 'Export' }).click()
		await page.getByRole('menu').locator('[data-menu-trailing]').first().waitFor()
		const { rows } = await rowShapes(page)
		const start = rows[0]!.x
		expect(rows.every((r) => r.x === start)).toBe(true)
		expect(start).toBeLessThan(16)
	})

	test('a row with a shortcut is as tall as one without, and its corners nest in the menu’s', async ({ page }) => {
		await open(page)
		const { radius, inset, rows } = await rowShapes(page)
		const items = rows.filter((r) => r.row)
		expect(new Set(items.map((r) => r.h)).size, items.map((r) => `${r.name} ${r.h}`).join(', ')).toBe(1)
		// Concentric corners: a row's radius is the menu's less the inset it sits in.
		for (const r of items) expect(r.radius).toBe(Math.max(0, radius - inset))
	})

	test('a menu keeps a gap from the edge of the window', async ({ page }) => {
		const bottom = async () => {
			const box = (await page.getByRole('menu').boundingBox())!
			return box.y + box.height
		}
		await page.setViewportSize({ width: 800, height: 260 })
		await open(page)
		expect(await bottom()).toBeLessThanOrEqual(260 - 8 + 0.5)
		// On a phone's width it's a sheet, which keeps the gap once it has slid in.
		await page.setViewportSize({ width: 420, height: 260 })
		await page.reload()
		await open(page)
		await expect.poll(bottom).toBeLessThanOrEqual(260 - 8 + 0.5)
		expect((await page.getByRole('menu').boundingBox())!.y).toBeGreaterThanOrEqual(0)
	})
})

test('Select: a disabled option dims its description with its label, never darker than it', async ({ page }) => {
	await page.goto('/#/solo/part:select')
	await page.locator('[data-slot="select-trigger"]').first().click()
	const off = page.locator('[role="option"][data-disabled]').filter({ has: page.locator('[data-slot="select-item-description"]') }).first()
	const [name, line] = await off.evaluate((row) => {
		const seen = (el: Element) => {
			let alpha = 1
			for (let e: Element | null = el; e && e !== row.parentElement; e = e.parentElement) alpha *= Number(getComputedStyle(e).opacity)
			return alpha
		}
		return [seen(row.querySelector('[data-slot="menu-item-text"]')!), seen(row.querySelector('[data-slot="select-item-description"]')!)]
	})
	expect(name).toBeLessThan(1)
	expect(line).toBe(name)
})

test('Popover: setting rows sit at a menu’s 32px pitch', async ({ page }) => {
	await page.goto('/#/solo/part:popover')
	await page.getByRole('button', { name: 'View options' }).click()
	await expect(page.locator('[data-slot="popover-content"] .parasol-setting').first()).toBeVisible()
	await page.locator('[data-slot="popover-content"]').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)))
	const tops = await page.locator('[data-slot="popover-content"] .parasol-setting').evaluateAll((rows) => rows.map((r) => r.getBoundingClientRect().top))
	expect(tops.length).toBeGreaterThan(1)
	for (let i = 1; i < tops.length; i++) expect(Math.round(tops[i]! - tops[i - 1]!)).toBe(32)
})

test.describe('Checkbox and RadioGroup', () => {
	const pitch = (page: Page, slot: string) =>
		page.locator(`[data-slot="${slot}"]`).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top).slice(1).map((top, i, all) => Math.round(top - (i ? all[i - 1]! : els[0]!.getBoundingClientRect().top))))

	test('a list of checkboxes and a radio group share one row pitch', async ({ page }) => {
		await page.goto('/#/solo/part:checkbox')
		await expect(page.locator('[data-slot="checkbox"]').first()).toBeVisible()
		const boxes = await pitch(page, 'checkbox')
		await page.goto('/#/solo/part:radiogroup')
		await expect(page.locator('[data-slot="radio-group-item"]').first()).toBeVisible()
		const radios = await pitch(page, 'radio-group-item')
		expect(new Set([...boxes, ...radios]).size, `checkbox ${boxes}, radio ${radios}`).toBe(1)
	})

	test('a mixed (indeterminate) box is filled like a ticked one', async ({ page }) => {
		await page.goto('/#/solo/part:checkbox')
		await page.getByText('Highlights', { exact: true }).click()
		const all = page.locator('[data-slot="checkbox"]').first()
		await expect(all).toHaveAttribute('data-state', 'indeterminate')
		const mixed = await all.evaluate((el) => getComputedStyle(el).backgroundColor)
		await page.getByText('Notes', { exact: true }).click()
		await expect(all).toHaveAttribute('data-state', 'checked')
		expect(mixed).toBe(await all.evaluate((el) => getComputedStyle(el).backgroundColor))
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

test.describe('Sidebar rows and sections', () => {
	/** A row's own button's background, by its label. */
	const fill = (page: Page, label: string) =>
		page.locator('.parasol-sidebar-item', { hasText: label }).first().evaluate((el) => getComputedStyle(el).backgroundColor)

	test('a nested row’s open ⋯ menu lights only that row, not the rows above it', async ({ page }) => {
		await page.goto('/#/solo/part:sidebaritem')
		const nav = page.getByRole('navigation', { name: 'Example rows' })
		const rest = await fill(page, 'A folder')
		await nav.getByText('A row inside').hover()
		await page.getByRole('button', { name: 'Row inside menu' }).click()
		await expect(page.getByRole('menu')).toBeVisible()
		await page.mouse.move(1, 1)
		await expect.poll(() => fill(page, 'A row inside')).not.toBe(rest)
		expect(await fill(page, 'A folder')).toBe(rest)
	})

	test('a section’s actions hide at rest and show on hover, on focus and while their menu is open', async ({ page }) => {
		await page.goto('/#/solo/part:sidebar')
		const actions = page.getByTestId('sidebar-section-actions')
		const opacity = () => actions.evaluate((el) => getComputedStyle(el).opacity)
		await page.mouse.move(1, 1)
		await expect.poll(opacity).toBe('0')
		await page.getByText('Labels', { exact: true }).hover()
		await expect.poll(opacity).toBe('1')
		await page.mouse.move(1, 1)
		await expect.poll(opacity).toBe('0')
		await page.getByTestId('labels-options').focus()
		await expect.poll(opacity).toBe('1')
		await page.keyboard.press('Enter')
		await expect(page.getByRole('menuitem', { name: 'New label' })).toBeVisible()
		await page.mouse.move(1, 1)
		expect(await opacity()).toBe('1')
		await page.keyboard.press('Escape')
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
			// The list's first row, a heading's (Pinned) or an option's.
			const first = root.querySelector('[data-testid="list-heading"], [role="option"]')!.getBoundingClientRect()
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

test.describe('Tree', () => {
	// Each level steps right of its parent (the 2026-12 alignment audit: a child's label started 6px
	// left of its parent's when the parent had an icon and the child didn't).
	test('a child row starts right of its parent at every density', async ({ page }) => {
		await page.goto('/#/solo/part:tree')
		const tree = page.getByTestId('solo').getByRole('tree')
		await tree.getByRole('treeitem').first().waitFor()
		for (const density of ['', 'desktop', 'large']) {
			const rows = await tree.evaluate((el, density) => {
				const box = el.parentElement!
				if (density) box.setAttribute('data-parasol-density', density)
				else box.removeAttribute('data-parasol-density')
				const left = (e: Element | null) => (e ? e.getBoundingClientRect().left : NaN)
				return [...el.querySelectorAll<HTMLElement>('[role="treeitem"]')].map((item) => ({
					level: Number(item.getAttribute('aria-level')),
					twisty: left(item.querySelector('.parasol-tree-twisty')),
					// Where the row's content starts: its icon, else its label.
					lead: left(item.querySelector(':scope > svg') ?? item.querySelector('.parasol-tree-label')),
					label: left(item.querySelector('.parasol-tree-label')),
				}))
			}, density)
			let checked = 0
			rows.forEach((row, i) => {
				const parent = rows.slice(0, i).findLast((r) => r.level === row.level - 1)
				if (!parent || parent.level === 1) return // a section's heading isn't a parent row
				checked++
				expect(row.twisty, `level ${row.level} row ${i}, density ${density || 'base'}`).toBeGreaterThan(parent.twisty)
				expect(row.lead, `level ${row.level} row ${i}, density ${density || 'base'}`).toBeGreaterThanOrEqual(parent.label - 0.5)
				expect(row.label).toBeGreaterThan(parent.label)
			})
			expect(checked).toBeGreaterThan(0)
		}
	})
})

test.describe('List view', () => {
	// The time or date at the end of each row is one column: one left edge and one right edge down the
	// list, nothing cut (the 2026-12 alignment audit: edges moved ~24px row to row, "Nov 24, 2…").
	test('the dates and properties at the row ends line up as columns, uncut', async ({ page }) => {
		await page.goto('/#/solo/part:listrows')
		const solo = page.getByTestId('solo')
		await solo.locator('.parasol-list-item-meta').first().waitFor()
		await solo.getByTestId('example-list-inline').locator('.dv-inline').first().waitFor()
		const got = await solo.evaluate((root) => {
			const edges = (els: Element[]) => ({
				lefts: new Set(els.map((e) => Math.round(e.getBoundingClientRect().left))).size,
				rights: new Set(els.map((e) => Math.round(e.getBoundingClientRect().right))).size,
			})
			const cut = (els: Element[]) => els.filter((e) => e.scrollWidth > e.clientWidth + 0.5).map((e) => e.textContent)
			const meta = [...root.querySelectorAll('.parasol-list-item-meta')]
			const inline = root.querySelector('[data-testid="example-list-inline"]')!
			const byField = new Map<string, Element[]>()
			for (const f of inline.querySelectorAll('.dv-inline .dv-field[data-field]')) byField.set((f as HTMLElement).dataset.field!, [...(byField.get((f as HTMLElement).dataset.field!) ?? []), f])
			return {
				meta: { n: meta.length, ...edges(meta), cut: cut(meta), tabular: getComputedStyle(meta[0]).fontVariantNumeric },
				fields: [...byField].map(([field, els]) => ({ field, n: els.length, ...edges(els), cut: cut([...inline.querySelectorAll(`.dv-field[data-field="${field}"] .dv-text`)]) })),
				dates: [...inline.querySelectorAll('.dv-field[data-field="due"] .dv-text')].map((e) => e.textContent),
				// A row's line of properties is the line's width, so a value's share of it (half) is of
				// the room there, not of a box shrunk to the values (which cut "Marcus R…" with room to spare).
				lines: [...root.querySelectorAll('.dv-line')].map((line) => Math.round(line.getBoundingClientRect().right - line.querySelector('.dv-fields')!.getBoundingClientRect().right)),
			}
		})
		expect(got.meta.n).toBeGreaterThan(1)
		expect(got.meta).toMatchObject({ lefts: 1, rights: 1, cut: [], tabular: 'tabular-nums' })
		expect(got.fields.length).toBeGreaterThan(1)
		for (const f of got.fields) expect(f, f.field).toMatchObject({ lefts: 1, rights: 1, cut: [] })
		// A date in a row's trail is short, as the title line's is: "Nov 24", not "Nov 24, 2026".
		for (const d of got.dates) expect(d).not.toMatch(/\d{4}/)
		expect(got.lines.length).toBeGreaterThan(0)
		for (const gap of got.lines) expect(gap).toBe(0)
	})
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

// The block editor's own floating menus (slash menu, format bar, link field) in an embedded shell.
const editorBlock = (page: Page, text: string) => page.locator('.pm-doc > *').filter({ hasText: text }).first()
async function openEditor(page: Page) {
	await page.goto('/#/solo/rule:81')
	await expect(page.locator('.pm-doc')).toBeVisible()
}

/**
 * Puts the page's shell in an embedder's frame: offset on the page, `contain: strict` (so it is what
 * fixed elements are placed against), `width` × `height`.
 */
async function embedShell(page: Page, width: number, height: number) {
	await page.evaluate(([w, h]) => {
		const shell = document.querySelector('.pm-doc')!.closest<HTMLElement>('[data-parasol-desktop-shell]')!
		const frame = document.createElement('div')
		frame.dataset.testid = 'embed-frame'
		Object.assign(frame.style, { position: 'absolute', left: '120px', top: '80px', width: `${w}px`, height: `${h}px`, contain: 'strict', overflow: 'hidden' })
		shell.before(frame)
		frame.append(shell)
	}, [width, height])
}
const rectOf = (page: Page, testid: string) => page.getByTestId(testid).evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect)
const shellRect = (page: Page) => page.evaluate(() => document.querySelector('.pm-doc')!.closest('[data-parasol-desktop-shell]')!.getBoundingClientRect().toJSON() as DOMRect)
function expectInside(inner: DOMRect, outer: DOMRect) {
	expect(inner.left).toBeGreaterThanOrEqual(outer.left - 0.5)
	expect(inner.top).toBeGreaterThanOrEqual(outer.top - 0.5)
	expect(inner.right).toBeLessThanOrEqual(outer.right + 0.5)
	expect(inner.bottom).toBeLessThanOrEqual(outer.bottom + 0.5)
}

test.describe('Editor menus in an embedded shell', () => {
	test('in a shell inside an offset contain: strict frame, the / menu opens at the caret and inside the shell', async ({ page }) => {
		await openEditor(page)
		await embedShell(page, 900, 600)
		await editorBlock(page, 'Stove').click()
		await page.keyboard.press('End')
		await page.keyboard.press('Enter')
		await page.keyboard.type('/')
		await expect(page.getByTestId('slash-menu')).toBeVisible()
		const caret = await page.evaluate(() => getSelection()!.getRangeAt(0).getBoundingClientRect().toJSON() as DOMRect)
		const menu = await rectOf(page, 'slash-menu')
		// Its own (outer) list box: from the caret's left, just below it or just above it.
		const list = await page.getByTestId('slash-menu').evaluate((el) => (el.closest('.pm-float') ?? el).getBoundingClientRect().toJSON() as DOMRect)
		expect(Math.abs(list.left - caret.left)).toBeLessThan(12)
		expect(Math.min(Math.abs(list.top - caret.bottom), Math.abs(caret.top - list.bottom))).toBeLessThan(12)
		expectInside(menu, await shellRect(page))
	})

	test('in a shell 348px wide inside a contain: strict frame, the format bar and its link field stay inside the shell', async ({ page }) => {
		await openEditor(page)
		await embedShell(page, 348, 600)
		await editorBlock(page, 'Start a drag').dblclick()
		const bar = page.getByTestId('format-bar')
		await expect(bar).toBeVisible()
		const shell = await shellRect(page)
		expectInside(await rectOf(page, 'format-bar'), shell)
		await bar.getByRole('button', { name: 'Link', exact: true }).click()
		await expect(bar.getByLabel('Link address')).toBeFocused()
		await page.keyboard.type('a')
		await expect(page.getByTestId('link-field')).toBeVisible()
		expectInside(await rectOf(page, 'format-bar'), shell)
		expectInside(await rectOf(page, 'link-field'), shell)
	})
})

test.describe('Views in an embedded shell', () => {
	test('the scroll position label sits beside the thumb inside an offset contain: strict frame', async ({ page }) => {
		await page.goto('/#/perf?rows=2000&kind=table')
		const sc = page.locator('.dv-scroll').first()
		await expect(page.locator('[data-row-id]').first()).toBeVisible()
		// The view's own box becomes an embedder's frame: offset on the page, `contain: strict`.
		await sc.evaluate((el) => {
			const frame = el.closest<HTMLElement>('[data-view-host-root]')!.parentElement!
			const r = frame.getBoundingClientRect()
			Object.assign(frame.style, { contain: 'strict', width: `${r.width - 240}px`, height: `${r.height - 80}px`, marginLeft: '120px', marginTop: '80px' })
		})
		const box = await sc.boundingBox()
		await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
		await page.mouse.wheel(0, 4000)
		const pop = page.getByTestId('scroll-popout')
		await expect(pop).toHaveClass(/shown/)
		const { label, bar } = await sc.evaluate((el) => {
			const r = el.getBoundingClientRect()
			const range = el.scrollHeight - el.clientHeight
			const thumbMiddle = r.top + el.clientTop + (el.scrollTop / range) * el.clientHeight
			return {
				label: document.querySelector('[data-testid="scroll-popout"]')!.getBoundingClientRect().toJSON() as DOMRect,
				bar: { right: r.left + el.clientLeft + el.clientWidth, thumbMiddle },
			}
		})
		// Just left of the scrollbar, level with the thumb (a thumb's height either way).
		expect(bar.right - label.right).toBeGreaterThanOrEqual(0)
		expect(bar.right - label.right).toBeLessThan(24)
		expect(Math.abs((label.top + label.bottom) / 2 - bar.thumbMiddle)).toBeLessThan(60)
	})
})

test.describe('Sidebar beside an open end pane', () => {
	// Every layout, on <html> or on a frame around the shell (an embedder's: look.css scopes it there).
	const LAYOUTS = ['flush', 'float', 'inset', 'islands']
	for (const [layout, on] of LAYOUTS.flatMap((l) => [[l, 'html'], [l, 'frame']])) {
		test(`${layout} on the ${on}: the main area's near edge follows the sidebar, its content slides with it, and its far edge stays still`, async ({ page }) => {
			await page.goto('/#/views')
			await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
			await page.reload()
			await page.locator('.parasol-desktop').getByText('Feature list', { exact: true }).first().click()
			await page.getByTestId('list-item').first().dblclick()
			const END = "[data-parasol-dock][data-side='end'][data-open]:not([data-fill])"
			await expect(page.locator(END)).toBeVisible()
			await page.evaluate(([l, on]) => {
				const shell = document.querySelector<HTMLElement>('.parasol-desktop-shell')!
				const root = on === 'html' ? document.documentElement : shell.parentElement!
				if (l === 'flush') root.setAttribute('data-parasol-look', '')
				else root.dataset.parasolLayout = l
			}, [layout, on])
			if (on === 'frame' && layout !== 'flush') await expect(page.locator('.parasol-desktop-main').first()).toHaveCSS('overflow', 'clip')
			for (const way of ['collapse', 'expand']) {
				const seen = await page.evaluate(async (END) => {
					// The pane's own opening and the last toggle's motion are over first.
					while (document.getAnimations().some((a) => a.playState === 'running')) await new Promise(requestAnimationFrame)
					const nav = document.querySelector<HTMLElement>('.parasol-sidebar:not([inert])')!
					// Long enough to sample frames on a slow CI runner too.
					nav.style.setProperty('--parasol-duration-base', '2000ms')
					const main = document.querySelector<HTMLElement>('.parasol-desktop-main')!
					const pane = document.querySelector<HTMLElement>(END)!
					// The near edge's marker: the main content's first button (it slides with the edge, as in a
					// desktop app, rather than the edge wiping across content that stays put).
					const marker = [...main.querySelectorAll<HTMLElement>('button')]
						.filter((b) => !pane.contains(b) && b.getBoundingClientRect().width > 0)
						.reduce((a, b) => (b.getBoundingClientRect().left < a.getBoundingClientRect().left ? b : a))
					const inset = (el: Element, side: 'left' | 'right') => {
						const m = /inset\(([^)]*)\)/.exec(getComputedStyle(el).clipPath)
						if (!m) return 0
						const [t, r = t, , l = r] = m[1]!.split(' round ')[0]!.trim().split(/\s+/).map(parseFloat)
						return side === 'left' ? l! : r!
					}
					/** The sidebar's visible far edge: the copy of the open nav while it is clipped away, else the nav. */
					const navEdge = () => {
						const ghost = document.querySelector<HTMLElement>('.parasol-sidebar[inert]')
						const el = ghost ?? nav
						return el.getBoundingClientRect().right - inset(el, 'right')
					}
					const nearEdge = () => main.getBoundingClientRect().left + inset(main, 'left')
					const p0 = pane.getBoundingClientRect()
					const m0 = marker.getBoundingClientRect().left - nearEdge()
					const right0 = main.getBoundingClientRect().right
					const width0 = nav.getBoundingClientRect().width
					const toggle = nav.querySelector<HTMLElement>('.parasol-sidebar-toggle')!
					toggle.focus()
					toggle.click()
					const gaps: number[] = []
					let paneMoved = 0
					let markerDrift = 0
					let edgeMoved = 0
					const end = performance.now() + 2200
					while (performance.now() < end) {
						await new Promise(requestAnimationFrame)
						const p = pane.getBoundingClientRect()
						paneMoved = Math.max(paneMoved, Math.abs(p.left - p0.left), Math.abs(p.right - p0.right))
						markerDrift = Math.max(markerDrift, Math.abs(marker.getBoundingClientRect().left - nearEdge() - m0))
						edgeMoved = Math.max(edgeMoved, Math.abs(main.getBoundingClientRect().right - right0))
						gaps.push(nearEdge() - navEdge())
					}
					// The gap between the sidebar and the main area once it's settled: the layout's.
					const gap = nearEdge() - navEdge()
					return { kept: document.activeElement === toggle, paneMoved, markerDrift, edgeMoved, gap, worst: Math.max(...gaps.map((g) => Math.abs(g - gap))), frames: gaps.length, changed: Math.abs(nav.getBoundingClientRect().width - width0) }
				}, END)
				expect(seen.changed, `${way}: the sidebar changed width`).toBeGreaterThan(20)
				expect(seen.frames, `${way}: frames sampled`).toBeGreaterThan(5)
				expect(seen.kept, `${way}: the sidebar's button keeps focus`).toBe(true)
				expect(seen.paneMoved, `${way}: the pane stays still`).toBeLessThan(1)
				expect(seen.markerDrift, `${way}: the content keeps its place against the near edge`).toBeLessThan(1.5)
				expect(seen.edgeMoved, `${way}: the main area's far edge stays still`).toBeLessThan(1)
				expect(seen.worst, `${way}: the near edge keeps the layout's ${seen.gap}px from the sidebar in every frame`).toBeLessThan(1.5)
			}
		})
	}
})

test.describe('Looks on part of a page', () => {
	/** The catalog's shell and, inside it, the Desktop shell example's: two shells on one page. */
	async function looks(page: import('@playwright/test').Page) {
		return page.evaluate(() =>
			[...document.querySelectorAll<HTMLElement>('.parasol-desktop-shell')].slice(0, 2).map((shell) => {
				const main = getComputedStyle(shell.querySelector(':scope > .parasol-desktop-main')!)
				const nav = shell.querySelector<HTMLElement>(':scope > .parasol-sidebar')
				return { gap: main.marginTop, radius: main.borderTopLeftRadius, clip: main.overflow, sidebarRadius: nav ? getComputedStyle(nav).borderTopLeftRadius : null }
			}),
		)
	}
	/** The example's shell is a phone's stack in its column, and a stacked shell is never a card: widen its frame past the stack. */
	const unstack = async (page: Page) => {
		await page.evaluate(() => (document.querySelectorAll<HTMLElement>('.parasol-desktop-shell')[1].parentElement!.style.minWidth = '800px'))
		await expect(page.locator('.parasol-desktop-shell[data-stack]')).toHaveCount(0)
	}
	test('two shells on one page each take the layout of their nearest look root', async ({ page }) => {
		await page.goto('/#/part:desktopshell')
		await expect(page.locator('.parasol-desktop-shell')).toHaveCount(2)
		await unstack(page)
		await page.evaluate(() => {
			document.documentElement.dataset.parasolLayout = 'float'
			document.querySelectorAll<HTMLElement>('.parasol-desktop-shell')[1].parentElement!.dataset.parasolLayout = 'islands'
		})
		const [outer, inner] = await looks(page)
		// The page's Floating: a card with a gap, the sidebar on the window.
		expect(outer).toMatchObject({ gap: '8px', clip: 'clip', sidebarRadius: '0px' })
		expect(outer.radius).not.toBe('0px')
		// The frame's Islands: the sidebar is a card too.
		expect(inner).toMatchObject({ gap: '8px', clip: 'clip' })
		expect(inner.sidebarRadius).not.toBe('0px')
	})
	test('a stacked shell (a phone) is never a card: no gap, corners or edge on its screens', async ({ page }) => {
		await page.goto('/#/part:desktopshell')
		await expect(page.locator('.parasol-desktop-shell[data-stack]')).toHaveCount(1)
		for (const layout of ['float', 'inset', 'islands']) {
			await page.evaluate((layout) => (document.documentElement.dataset.parasolLayout = layout), layout)
			const [, inner] = await looks(page)
			expect(inner, layout).toMatchObject({ gap: '0px', radius: '0px', sidebarRadius: '0px' })
			const edge = await page.evaluate(() => getComputedStyle(document.querySelector('.parasol-desktop-shell[data-stack] > .parasol-desktop-main')!, '::after').content)
			expect(edge, layout).toBe('none')
		}
	})
	test('a flush look root inside a card page is flush', async ({ page }) => {
		await page.goto('/#/part:desktopshell')
		await expect(page.locator('.parasol-desktop-shell')).toHaveCount(2)
		await unstack(page)
		await page.evaluate(() => {
			document.documentElement.dataset.parasolLayout = 'islands'
			document.querySelectorAll<HTMLElement>('.parasol-desktop-shell')[1].parentElement!.setAttribute('data-parasol-look', '')
		})
		const [outer, inner] = await looks(page)
		expect(outer.gap).toBe('8px')
		expect(inner).toMatchObject({ gap: '0px', radius: '0px', sidebarRadius: '0px' })
		expect(inner.clip).not.toBe('clip')
	})
})
