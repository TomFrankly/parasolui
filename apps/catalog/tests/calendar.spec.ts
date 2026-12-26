// The date picker and the Calendar layout in the catalog: a date cell opens the picker (typed
// dates, the month's keys, Today), the "By day added" calendar shows the features on their days,
// steps months, drags a feature to another day (⌘Z puts it back), opens one on a click, and a
// read-only source shows the same calendar with no dragging. Saving to the catalog's data is
// stopped, so a run leaves nothing behind.
import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'

const DAY = new Date('2026-11-23T12:00:00')

async function views(page: Page) {
	await page.clock.setFixedTime(DAY)
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/views')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:views'))
	await page.reload()
}

test('a date cell opens the date picker: type a date, or pick one with the keys', async ({ page }) => {
	await views(page)
	const cell = page.locator('[role="gridcell"][id$="-added"]').first()
	await cell.dblclick()
	const panel = page.getByTestId('date-panel')
	await expect(panel).toBeVisible()
	await expect(panel.getByTestId('date-month')).toBeVisible()
	// The keys: → a day on, Enter picks and closes.
	const before = await panel.getByTestId('date-input-start').inputValue()
	await page.keyboard.press('ArrowRight')
	await page.keyboard.press('Enter')
	await expect(panel).toBeHidden()
	await expect(cell).not.toHaveText(before)
	// Typed: "Dec 3" is this year's.
	await cell.dblclick()
	await page.getByTestId('date-input-start').fill('Dec 3')
	await page.getByTestId('date-input-start').press('Enter')
	await expect(cell).toContainText('Dec 3, 2026')
})

test('the calendar shows features on their days, steps months, and drags one to another day', async ({ page }) => {
	await views(page)
	await page.locator('.parasol-desktop').getByText('By day added', { exact: true }).first().click()
	const cal = page.getByTestId('calendar')
	await expect(cal).toBeVisible()
	await expect(page.getByTestId('calendar-title')).toHaveText('November 2026')
	const items = cal.getByTestId('calendar-item')
	await expect(items.first()).toBeVisible()
	// The view's shown properties are a line under each title; the date it's placed by isn't.
	await expect(items.first().locator('.dv-cal-props [data-field="status"]')).toBeVisible()
	await expect(items.first().locator('.dv-cal-props [data-field="added"]')).toHaveCount(0)
	await page.screenshot({ path: 'test-results/calendar-month.png' })

	await page.getByTestId('calendar-prev').click()
	await expect(page.getByTestId('calendar-title')).toHaveText('October 2026')
	await page.getByTestId('calendar-today').click()
	await expect(page.getByTestId('calendar-title')).toHaveText('November 2026')

	// Drag the first feature in the month three days on.
	const item = items.first()
	const id = await item.getAttribute('data-row-id')
	const from = await item.evaluate((el) => (el.closest('[data-day]') as HTMLElement).dataset.day!)
	const to = await page.evaluate((d) => {
		const [y, m, dd] = d.split('-').map(Number)
		const t = new Date(y, m - 1, dd + 3)
		return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
	}, from)
	const target = cal.locator(`[data-day="${to}"]`)
	const a = (await item.boundingBox())!
	const b = (await target.boundingBox())!
	await page.mouse.move(a.x + 10, a.y + a.height / 2)
	await page.mouse.down()
	await page.mouse.move(a.x + 30, a.y + a.height / 2, { steps: 4 })
	await page.mouse.move(b.x + b.width / 2, b.y + b.height - 6, { steps: 8 })
	await expect(target).toHaveClass(/drop/)
	await page.mouse.up()
	await expect(target.locator(`[data-row-id="${id}"]`)).toBeVisible()
	await page.keyboard.press('ControlOrMeta+z')
	await expect(cal.locator(`[data-day="${from}"] [data-row-id="${id}"]`)).toBeVisible()

	// A click opens the feature's page.
	await cal.locator(`[data-row-id="${id}"]`).click()
	await expect(page.getByTestId('item-page')).toBeVisible()

	// Week.
	await page.getByRole('radio', { name: 'Week', exact: true }).click()
	await expect(cal).toHaveAttribute('data-span', 'week')
	await expect(cal.getByTestId('calendar-hours-day')).toHaveCount(7)
	await page.screenshot({ path: 'test-results/calendar-week.png' })
})

test('the calendar example: +N more lists a busy day; read-only has no dragging or New', async ({ page }) => {
	await page.clock.setFixedTime(DAY)
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/solo/part:calendarof')
	const ex = page.getByTestId('calendar-example')
	// The busy day: four plans five days on.
	const more = ex.locator('[data-day="2026-11-28"]').getByTestId('calendar-more')
	await expect(more).toBeVisible()
	await more.click()
	await expect(page.getByTestId('calendar-more-item')).toHaveCount(4)
	await page.screenshot({ path: 'test-results/calendar-more.png' })
	await page.keyboard.press('Escape')
	// In every week its events and each "+N more" sit inside the week, none over another, measured
	// from their real heights.
	const fits = () =>
		ex.evaluate((el) =>
			[...el.querySelectorAll<HTMLElement>('[data-testid="calendar-week"]')].flatMap((w) => {
				const week = w.getBoundingClientRect()
				const boxes = [...w.querySelectorAll<HTMLElement>('[data-testid="calendar-item"], [data-testid="calendar-more"]')].map((b) => b.getBoundingClientRect())
				const apart = (a: DOMRect, b: DOMRect) => a.bottom <= b.top + 1 || b.bottom <= a.top + 1 || a.right <= b.left + 1 || b.right <= a.left + 1
				return boxes.map((b, i) => b.bottom <= week.bottom + 0.5 && boxes.every((o, j) => i === j || apart(b, o)))
			}),
		)
	expect(await fits()).not.toContain(false)
	// Title lines: 2 makes every event in the month a line taller, and the count still fits.
	const offsite = ex.getByTestId('calendar-item').filter({ hasText: 'Offsite' })
	const before = (await offsite.boundingBox())!.height
	await ex.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('calendar-title-lines').click()
	await page.getByTestId('calendar-title-lines-2').click()
	await expect(page.getByTestId('calendar-title-lines')).toHaveText(/2 lines/)
	await page.keyboard.press('Escape')
	await page.keyboard.press('Escape')
	await expect.poll(async () => (await offsite.boundingBox())!.height).toBeGreaterThan(before + 10)
	// The count is worked out again a frame after the events have grown.
	await expect.poll(fits).not.toContain(false)
	// Auto: a long title wraps to the lines it needs, a short one keeps one line, and it all still fits.
	const long = ex.getByTestId('calendar-item').filter({ hasText: 'onboarding flow' })
	await ex.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('calendar-title-lines').click()
	await page.getByTestId('calendar-title-lines-auto').click()
	await expect(page.getByTestId('calendar-title-lines')).toHaveText(/Auto/)
	await page.keyboard.press('Escape')
	await page.keyboard.press('Escape')
	await expect.poll(async () => (await offsite.boundingBox())!.height).toBeCloseTo(before, 0)
	await expect.poll(async () => (await long.boundingBox())!.height).toBeGreaterThan(before + 20)
	await expect.poll(fits).not.toContain(false)
	await page.screenshot({ path: 'test-results/calendar-auto.png' })
	// New on a full day: its "+N more" list opens with the new row's title being typed there.
	const busy = ex.locator('[data-day="2026-11-28"]')
	await busy.hover()
	await busy.getByTestId('calendar-add').click()
	await expect(page.getByRole('dialog').getByRole('textbox')).toBeFocused()
	await page.keyboard.type('Retro')
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('calendar-more-item').filter({ hasText: 'Retro' })).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(ex.getByTestId('calendar-add').first()).toBeAttached()
	await page.getByTestId('calendar-read-only').click()
	await expect(ex.getByTestId('calendar-item').first()).toBeVisible()
	await expect(ex.getByTestId('calendar-add')).toHaveCount(0)
	await expect(ex.locator('.dv-cal-item.draggable')).toHaveCount(0)
})

test('the hours: a block drags to another time, its edge sets its end, a drag on a slot adds one', async ({ page }) => {
	await page.clock.setFixedTime(DAY)
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/solo/part:calendarof')
	const ex = page.getByTestId('calendar-example')
	await page.getByRole('radio', { name: 'Day', exact: true }).click()
	await expect(ex.getByTestId('calendar-hours-day')).toHaveCount(1)
	const block = ex.getByTestId('calendar-item').filter({ hasText: '1:1 with Sam' })
	await expect(block).toContainText('10:00 AM')
	await page.screenshot({ path: 'test-results/calendar-day.png' })
	// An hour down (48px), in quarter steps.
	const a = (await block.boundingBox())!
	await page.mouse.move(a.x + 20, a.y + 8)
	await page.mouse.down()
	await page.mouse.move(a.x + 20, a.y + 30, { steps: 4 })
	await page.mouse.move(a.x + 20, a.y + 8 + 48, { steps: 6 })
	await expect(ex.getByTestId('calendar-ghost')).toContainText('11:00 AM')
	await page.mouse.up()
	await expect(block).toContainText('11:00 AM')
	await page.keyboard.press('ControlOrMeta+z')
	await expect(block).toContainText('10:00 AM')
	// Its bottom edge: half an hour longer, so the time shows its end.
	const grip = block.getByTestId('calendar-resize')
	const g = (await grip.boundingBox())!
	await page.mouse.move(g.x + 10, g.y + g.height / 2)
	await page.mouse.down()
	await page.mouse.move(g.x + 10, g.y + g.height / 2 + 24, { steps: 6 })
	// The block itself grows while dragging: no ghost of either size, and it keeps its hover look
	// though the pointer has left it.
	await expect(ex.getByTestId('calendar-ghost')).toHaveCount(0)
	await expect(block).toHaveClass(/sizing/)
	await expect(block).toContainText('10:00 AM – 11:00 AM')
	await page.mouse.up()
	await expect(block).toContainText('10:00 AM – 11:00 AM')
	// A drag from 2 PM to 3:30 PM on an empty slot adds a row there.
	const day = ex.getByTestId('calendar-hours-day')
	const d = (await day.boundingBox())!
	const top = await day.evaluate((el) => el.getBoundingClientRect().top)
	const before = await ex.getByTestId('calendar-item').count()
	await page.mouse.move(d.x + d.width - 40, top + 14 * 48 + 2)
	await page.mouse.down()
	await page.mouse.move(d.x + d.width - 40, top + 15 * 48, { steps: 4 })
	await page.mouse.move(d.x + d.width - 40, top + 15.5 * 48, { steps: 4 })
	await page.mouse.up()
	await expect(ex.getByTestId('calendar-item')).toHaveCount(before + 1)
	await page.keyboard.type('Focus time')
	await page.keyboard.press('Enter')
	await expect(ex.getByTestId('calendar-item').filter({ hasText: 'Focus time' })).toContainText('2:00 PM – 3:30 PM')
	await page.screenshot({ path: 'test-results/calendar-day-added.png' })
})

test('Show weekends off leaves Saturdays and Sundays out of the month', async ({ page }) => {
	await page.clock.setFixedTime(DAY)
	await page.goto('/#/solo/part:calendarof')
	const ex = page.getByTestId('calendar-example')
	await expect(ex.getByTestId('calendar-day').first()).toBeVisible()
	await ex.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('calendar-weekends').click()
	await expect(ex.locator('[data-testid="calendar-week"]').first().getByTestId('calendar-day')).toHaveCount(5)
	await page.keyboard.press('Escape')
	await page.screenshot({ path: 'test-results/calendar-no-weekends.png' })
})

test('the date picker example: the trigger opens the month; End date picks a range', async ({ page }) => {
	await page.clock.setFixedTime(DAY)
	await page.goto('/#/solo/part:datepicker')
	const pickers = page.getByTestId('date-picker')
	await expect(pickers.first()).toHaveText(/Nov 26, 2026/)
	await pickers.first().click()
	await expect(page.getByTestId('date-panel')).toBeVisible()
	await page.waitForTimeout(300)
	await page.screenshot({ path: 'test-results/date-picker.png' })
	await page.keyboard.press('PageDown')
	await page.keyboard.press('Enter')
	await expect(pickers.first()).toHaveText(/Dec 26, 2026/)
	await pickers.nth(1).click()
	await expect(page.getByTestId('date-input-end')).toBeVisible()
	await page.waitForTimeout(300)
	await page.screenshot({ path: 'test-results/date-range.png' })
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('date-panel')).toBeHidden()
})

test('the date picker: tom, the month and year grid, Expand and its presets, the Date format', async ({ page }) => {
	await page.clock.setFixedTime(DAY)
	await page.goto('/#/solo/part:datepicker')
	const pickers = page.getByTestId('date-picker')
	await pickers.first().click()
	const input = page.getByTestId('date-input-start')
	await input.fill('tom')
	await input.press('Enter')
	await expect(pickers.first()).toHaveText(/Nov 24, 2026/)
	// The month's name: the months, then the years.
	await pickers.first().click()
	await page.getByTestId('date-month').click()
	await expect(page.getByTestId('date-zoom-title')).toHaveText('2026')
	await page.getByTestId('date-zoom-title').click()
	await page.getByTestId('date-next').click()
	await page.getByRole('button', { name: '2030' }).click()
	await page.getByRole('button', { name: 'Feb' }).click()
	await expect(page.getByTestId('date-month')).toHaveText('February 2030')
	// The Date format.
	await page.getByTestId('date-format').click()
	await page.getByTestId('date-format-full').click()
	await page.keyboard.press('Escape')
	await expect(page.getByTestId('date-input-start')).toHaveValue('November 24, 2026')
	await page.keyboard.press('Escape')
	await expect(pickers.first()).toHaveText(/November 24, 2026/)
	// The wide one: presets.
	await pickers.nth(2).click()
	await expect(page.getByTestId('date-presets')).toBeVisible()
	await page.waitForTimeout(300)
	await page.screenshot({ path: 'test-results/date-wide.png' })
	await page.getByRole('button', { name: 'Last 7 days' }).click()
	await page.getByTestId('date-done').click()
	await expect(pickers.nth(2)).toHaveText(/Nov 17, 2026 → Nov 23, 2026/)
	// Expand off: no button.
	await page.getByTestId('date-example-expandable').click()
	await pickers.nth(2).click()
	await expect(page.getByTestId('date-expand')).toHaveCount(0)
})

test('Color by tints rows by their option; the sidebar lists them by day and goes to one', async ({ page }) => {
	await page.clock.setFixedTime(DAY)
	await page.route('**/__catalog/**', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()))
	await page.goto('/#/solo/part:calendarof')
	const ex = page.getByTestId('calendar-example')
	const review = ex.getByTestId('calendar-item').filter({ hasText: 'Design review' })
	await expect(review).toHaveAttribute('style', /--parasol-hue-violet/)
	// No team: the theme's colour.
	await expect(ex.getByTestId('calendar-item').filter({ hasText: 'Offsite' })).not.toHaveAttribute('style', /--parasol-hue/)
	// Color by None: every row the theme's.
	await ex.getByTestId('settings-toggle').click()
	await page.getByTestId('settings-layout').click()
	await page.getByTestId('calendar-color').click()
	await page.getByTestId('calendar-color-none').click()
	await expect(review).not.toHaveAttribute('style', /--parasol-hue/)
	await page.keyboard.press('Escape')
	await page.keyboard.press('Escape')
	// The sidebar: Demo day is in December; a click there goes to its month and selects it.
	await ex.getByTestId('calendar-sidebar-toggle').click()
	const side = ex.getByTestId('calendar-sidebar')
	await expect(side).toBeVisible()
	await expect(side.getByRole('heading', { name: 'Today' })).toBeVisible()
	await side.getByTestId('calendar-sidebar-item').filter({ hasText: 'Demo day' }).click()
	await expect(page.getByTestId('calendar-title')).toHaveText('December 2026')
	await expect(ex.locator('.dv-cal-scroll [data-testid="calendar-item"].on')).toContainText('Demo day')
	await page.screenshot({ path: 'test-results/calendar-sidebar.png' })
})

markKnown()

// The kit calendar's today was its number in the error red, and every unavailable weekend was
// struck through. Today is now a ring in the primary text color, unavailable days are only dimmed,
// and days from the months around are the faintest (Linear's).
test('the kit calendar: today is a primary ring, not red; unavailable days have no strike', async ({ page }) => {
	await page.clock.setFixedTime(DAY)
	await page.goto('/#/solo/part:calendar')
	const roles = await page.evaluate(() => {
		const probe = document.createElement('span')
		document.body.append(probe)
		const read = (v: string) => ((probe.style.color = `var(${v})`), getComputedStyle(probe).color)
		const out = { primary: read('--primary-text'), red: read('--destructive-text'), subtle: read('--subtle-foreground'), disabled: read('--disabled-foreground') }
		probe.remove()
		return out
	})
	const today = page.locator('[data-bits-day][data-today]')
	await expect(today).toHaveCSS('color', roles.primary)
	expect(await today.evaluate((e) => getComputedStyle(e).boxShadow)).toContain(roles.primary)
	expect(roles.primary).not.toBe(roles.red)
	const unavailable = page.locator('[data-bits-day][data-unavailable]:not([data-today]):not([data-outside-month])').first()
	await expect(unavailable).toHaveCSS('text-decoration-line', 'none')
	await expect(unavailable).toHaveCSS('color', roles.subtle)
	await expect(page.locator('[data-bits-day][data-outside-month]:not([data-unavailable])').first()).toHaveCSS('color', roles.disabled)
})
