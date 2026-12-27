// What a person types, pastes or drags in a view reaches the source whole, whatever happens while
// it is being typed. Needs a real browser: focus, blur, the clipboard, composing text and drags.
// The perf page's rows (`#/perf`), read straight from its source.
import { expect, test, type Page } from '@playwright/test'
import { pickLayout } from './views-helpers'

test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

type Edit = { row: string; field: string; value: unknown }
type Source = {
	rows: string[]
	cell(row: string, field: string): { value: unknown }
	put(rows: { id: string; values: Record<string, unknown> }[]): void
	write(edits: Edit[]): void
	removeRows(ids: string[]): void
	moveRows(ids: string[], to: number): void
	addField(type: string, name: string): string
	undo(): void
}
/** The page's source, kept on `window` so it can be read after the view has gone. */
type Kept = { __perf: { source: Source }; kept: Source }

async function open(page: Page, query = 'rows=60') {
	await page.goto(`/#/perf?${query}`)
	await page.reload()
	await expect(page.locator('[data-row-id], [data-testid="calendar"]').first()).toBeVisible()
	await page.evaluate(() => {
		const w = window as unknown as Kept
		w.kept = w.__perf.source
	})
}
const value = (page: Page, row: string, field: string) => page.evaluate(([r, f]) => (window as unknown as Kept).kept.cell(r, f).value ?? null, [row, field])
const cell = (page: Page, row: string, field: string) => page.locator(`[data-cell][data-row="${row}"][data-field="${field}"]`)
/** Adds a rich text property; hands back its id. */
const addNote = (page: Page) => page.evaluate(() => (window as unknown as Kept).kept.addField('text', 'Note'))
async function type(page: Page, row: string, field: string, text: string) {
	await cell(page, row, field).scrollIntoViewIfNeeded()
	await cell(page, row, field).click()
	await expect(cell(page, row, field).locator('input:focus, textarea:focus, [contenteditable="true"]:focus, [data-testid="date-day"]:focus')).toHaveCount(1)
	await page.keyboard.press('ControlOrMeta+a')
	await page.keyboard.type(text)
}

test.describe('text being typed is kept', () => {
	for (const kind of ['a number', 'rich text'] as const) {
		const setup = async (page: Page) => {
			await open(page)
			const field = kind === 'a number' ? 's0' : await addNote(page)
			await type(page, 'p2', field, '4321')
			return { field, read: async () => JSON.stringify(await value(page, 'p2', field)) }
		}
		test(`${kind}: a click on another value`, async ({ page }) => {
			const { read } = await setup(page)
			await cell(page, 'p5', 'name').click()
			await expect.poll(read).toContain('4321')
		})
		test(`${kind}: scrolled far away, then a click`, async ({ page }) => {
			await open(page, 'rows=2000')
			const field = kind === 'a number' ? 's0' : await addNote(page)
			await type(page, 'p2', field, '4321')
			await page.mouse.wheel(0, 20000)
			await page.waitForTimeout(400)
			await page.locator('[data-cell][data-field="name"]').nth(12).click()
			await expect.poll(async () => JSON.stringify(await value(page, 'p2', field))).toContain('4321')
		})
		test(`${kind}: other rows change from outside, and the typing goes on`, async ({ page }) => {
			const { read } = await setup(page)
			await page.evaluate(() => (window as unknown as Kept).kept.write([{ row: 'p1', field: 's1', value: 5 }]))
			await page.waitForTimeout(100)
			await page.keyboard.type('9')
			await page.keyboard.press('Enter')
			await expect.poll(read).toContain('43219')
		})
		test(`${kind}: its row moves from outside, and the typing goes on`, async ({ page }) => {
			const { read } = await setup(page)
			await page.evaluate(() => {
				;(window as unknown as Kept).kept.moveRows(['p2'], 20)
			})
			await page.waitForTimeout(100)
			await page.keyboard.type('9')
			await page.keyboard.press('Enter')
			await expect.poll(read).toContain('43219')
		})
		test(`${kind}: its row leaves the view (a search it no longer matches)`, async ({ page }) => {
			await open(page)
			const field = kind === 'a number' ? 's0' : await addNote(page)
			await page.getByTestId('search-button').first().click()
			await page.keyboard.type('Work 2')
			await expect(cell(page, 'p1', 'name')).toHaveCount(0)
			await type(page, 'p2', field, '4321')
			await page.evaluate(() => (window as unknown as Kept).kept.write([{ row: 'p2', field: 'name', value: 'Renamed elsewhere' }]))
			await expect(cell(page, 'p2', 'name')).toHaveCount(0)
			expect(JSON.stringify(await value(page, 'p2', field))).toContain('4321')
		})
		test(`${kind}: another layout picked`, async ({ page }) => {
			const { read } = await setup(page)
			await pickLayout(page, 'List')
			await expect.poll(read).toContain('4321')
		})
	}
	test('composed text (an input method), left with a click', async ({ page }) => {
		await open(page)
		await type(page, 'p2', 'name', 'A')
		const cdp = await page.context().newCDPSession(page)
		await cdp.send('Input.imeSetComposition', { text: 'かな', selectionStart: 2, selectionEnd: 2 })
		await cell(page, 'p5', 'no').click()
		await expect.poll(() => value(page, 'p2', 'name')).toBe('Aかな')
	})
	test('a choice typed by its whole name, left with a click', async ({ page }) => {
		await open(page)
		await cell(page, 'p2', 'gen').click()
		await page.keyboard.type('1800s')
		await page.waitForTimeout(150)
		await cell(page, 'p9', 'name').click()
		await expect.poll(() => value(page, 'p2', 'gen')).toBe('g5')
	})
})

/** The app goes to another page with no click that would end the typing first (Back, a shortcut). Enter first is the control. */
for (const [kind, field, text, end] of [
	['a title', 'name', '4321', ''],
	['a number', 'count', '4321', ''],
	['a number, Enter pressed', 'count', '4321', 'Enter'],
	['rich text', 'note', '4321', ''],
	['rich text, Enter pressed', 'note', '4321', 'Enter'],
	['a date', 'day', '2031-04-05', ''],
	['a date, Enter pressed', 'day', '2031-04-05', 'Enter'],
] as const)
	test(`${kind}: typed text is kept when the app goes to another page`, async ({ page }) => {
		await page.goto('/tests/leave-app/index.html')
		await type(page, 'p2', field, text)
		if (end) await page.keyboard.press(end)
		await page.keyboard.press('Alt+ArrowLeft')
		await expect(page.getByTestId('left')).toBeVisible()
		await expect.poll(async () => JSON.stringify(await value(page, 'p2', field))).toContain(text)
	})

test('options picked in a list of several are kept when the app goes to another page', async ({ page }) => {
	await page.goto('/tests/leave-app/index.html')
	await cell(page, 'p2', 'tags').click()
	await cell(page, 'p2', 'tags').getByText('Blue', { exact: true }).click()
	await page.keyboard.press('Alt+ArrowLeft')
	await expect(page.getByTestId('left')).toBeVisible()
	await expect.poll(() => value(page, 'p2', 'tags')).toEqual(['red', 'blue'])
})

test('Escape drops what was typed and keeps the old value; ⌘Z while typing undoes the typing only', async ({ page }) => {
	await open(page)
	await type(page, 'p1', 's0', '77')
	await page.keyboard.press('Enter')
	await expect.poll(() => value(page, 'p1', 's0')).toBe(77)
	const was = await value(page, 'p2', 's0')
	await type(page, 'p2', 's0', '88')
	await page.keyboard.press('ControlOrMeta+z')
	expect(await value(page, 'p1', 's0')).toBe(77)
	await page.keyboard.press('Escape')
	await page.waitForTimeout(100)
	expect(await value(page, 'p2', 's0')).toBe(was)
})

const block = (page: Page, rows: string[], fields: string[]) => Promise.all(rows.flatMap((r) => fields.map((f) => value(page, r, f))))
async function pick(page: Page, from: [string, string], to: [string, string]) {
	await cell(page, ...from).click()
	await page.keyboard.press('Escape')
	await cell(page, ...to).click({ modifiers: ['Shift'] })
}

test('a block copied, pasted and undone with the keys has the same values', async ({ page }) => {
	await open(page)
	const fields = ['no', 'type', 'gen']
	const from = await block(page, ['p1', 'p2', 'p3'], fields)
	const under = await block(page, ['p7', 'p8', 'p9'], fields)
	await pick(page, ['p1', 'no'], ['p3', 'gen'])
	await page.keyboard.press('ControlOrMeta+c')
	await cell(page, 'p7', 'no').click()
	await page.keyboard.press('Escape')
	await page.keyboard.press('ControlOrMeta+v')
	await expect.poll(() => block(page, ['p7', 'p8', 'p9'], fields)).toEqual(from)
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(() => block(page, ['p7', 'p8', 'p9'], fields)).toEqual(under)
})

test('a cut block pasted somewhere else has the same values, and two undos bring everything back', async ({ page }) => {
	await open(page)
	const fields = ['no', 'type', 'gen']
	const all = ['p1', 'p2', 'p7', 'p8']
	const start = await block(page, all, fields)
	await pick(page, ['p1', 'no'], ['p2', 'gen'])
	await page.keyboard.press('ControlOrMeta+x')
	await expect.poll(() => value(page, 'p1', 'no')).toBeNull()
	await cell(page, 'p7', 'no').click()
	await page.keyboard.press('Escape')
	await page.keyboard.press('ControlOrMeta+v')
	await expect.poll(() => block(page, ['p7', 'p8'], fields)).toEqual(start.slice(0, 6))
	await page.keyboard.press('ControlOrMeta+z')
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(() => block(page, all, fields)).toEqual(start)
})

test('the fill handle dragged over rows undoes to what they held', async ({ page }) => {
	await open(page)
	const rows = ['p1', 'p2', 'p3', 'p4', 'p5']
	const was = await block(page, rows, ['type'])
	await cell(page, 'p1', 'type').click()
	await page.keyboard.press('Escape')
	const from = (await page.getByTestId('fill-handle').boundingBox())!
	const to = (await cell(page, 'p4', 'type').boundingBox())!
	await page.mouse.move(from.x + 3, from.y + 3)
	await page.mouse.down()
	await page.mouse.move(to.x + 20, to.y + 10, { steps: 8 })
	await page.mouse.up()
	await expect.poll(() => value(page, 'p4', 'type')).toEqual(was[0])
	expect(await value(page, 'p5', 'type')).toEqual(was[4])
	await page.keyboard.press('ControlOrMeta+z')
	await expect.poll(() => block(page, rows, ['type'])).toEqual(was)
})

test('a date with a time opened and left with a click is the same stored value', async ({ page }) => {
	await open(page, 'rows=10&time=1')
	const was = await value(page, 'p2', 'seen')
	await cell(page, 'p2', 'seen').scrollIntoViewIfNeeded()
	await cell(page, 'p2', 'seen').click()
	await expect(page.getByTestId('date-editor')).toBeVisible()
	await page.getByTestId('perf').click({ position: { x: 2, y: 300 }, force: true })
	await expect(page.getByTestId('date-editor')).toHaveCount(0)
	expect(await value(page, 'p2', 'seen')).toBe(was)
})

test('a dated item dragged to another day keeps the moment’s time zone', async ({ page }) => {
	await open(page, 'rows=1&kind=calendar&time=1')
	await page.evaluate(() => {
		const d = new Date()
		const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-10`
		;(window as unknown as Kept).kept.write([{ row: 'p1', field: 'seen', value: `${day}T12:27:31Z` }])
	})
	const item = page.getByTestId('calendar-item').first()
	await expect(item).toBeVisible()
	const was = (await value(page, 'p1', 'seen')) as string
	const target = page.locator(`[data-day="${was.slice(0, 8)}12"]`).first()
	const a = (await item.boundingBox())!
	const b = (await target.boundingBox())!
	await page.mouse.move(a.x + 20, a.y + a.height / 2)
	await page.mouse.down()
	await page.mouse.move(b.x + 40, b.y + b.height / 2, { steps: 10 })
	await page.mouse.up()
	await expect.poll(() => value(page, 'p1', 'seen')).not.toBe(was)
	expect(new Date((await value(page, 'p1', 'seen')) as string).getTime()).toBe(new Date(was).getTime() + 2 * 86_400_000)
	expect(await value(page, 'p1', 'seen')).toBe(`${was.slice(0, 8)}12T12:27:31Z`)
})

test('Edit property on rows with different values, left with Enter and nothing typed, changes none', async ({ page }) => {
	await open(page)
	const rows = ['p1', 'p2', 'p3']
	const was = await block(page, rows, ['s0'])
	await page.getByTestId('row-pick').nth(0).click()
	await page.getByTestId('row-pick').nth(2).click({ modifiers: ['Shift'] })
	const button = page.getByTestId('bulk-field-s0')
	await button.click()
	await expect(page.getByTestId('bulk-editor').locator('input')).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('bulk-editor')).toHaveCount(0)
	expect(await block(page, rows, ['s0'])).toEqual(was)
})
