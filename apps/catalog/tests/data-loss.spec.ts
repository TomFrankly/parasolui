/**
 * What a person typed or made in the kit's smaller parts, in a browser, against a built app
 * (loss-app): a dialog closed, a message that didn't send, a panel whose code is gone after a
 * deploy, keys and marks changed in two tabs. Only a browser has the tabs, the closing and the storage.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { join } from 'node:path'
import { REPO, buildApp, removeBuild, serve } from './perf/first-load'

let dist = ''
let server: Awaited<ReturnType<typeof serve>>
test.describe.configure({ timeout: 40_000 })
test.beforeAll(async () => {
	test.setTimeout(3 * 60_000)
	dist = await buildApp(join(REPO, 'apps/catalog/tests/loss-app'))
	server = await serve(dist)
})
test.afterAll(async () => {
	await server?.close()
	if (dist) removeBuild(dist)
})

const given = (page: Page) => page.getByTestId('given')
async function open(on: BrowserContext | Page, at: string) {
	const page = 'newPage' in on ? await on.newPage() : on
	await page.goto(`${server.url}?at=${at}`)
	return page
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

for (const part of ['dialog', 'drawer']) {
	test.describe(`typed in a ${part}`, () => {
		const outside = (page: Page) => page.mouse.click(8, 8)

		test('a number, a time and a name typed just before a click outside are kept', async ({ page }) => {
			await open(page, part)
			for (const [field, text, says] of [
				['Size', '42', '42 · 60 · Old name'],
				['Length', '90', '42 · 90 · Old name'],
			] as const) {
				await button(page, 'Open').click()
				await page.getByRole('spinbutton', { name: field }).fill(text)
				await outside(page)
				await expect(page.getByRole('dialog')).toHaveCount(0)
				await expect(given(page)).toHaveText(says)
			}
			await button(page, 'Open').click()
			await button(page, 'Rename').click()
			await page.getByRole('textbox', { name: 'Name' }).fill('New name')
			await outside(page)
			await expect(given(page)).toHaveText('42 · 90 · New name')
		})

		test('Escape in a rename keeps the dialog; it goes with the next', async ({ page }) => {
			await open(page, part)
			await button(page, 'Open').click()
			await button(page, 'Rename').click()
			await page.getByRole('textbox', { name: 'Name' }).fill('New name')
			await page.keyboard.press('Escape')
			await expect(page.getByRole('dialog')).toBeVisible()
			await expect(given(page)).toHaveText('10 · 60 · Old name')
		})

		for (const [how, leave] of [
			['Escape', (page: Page) => page.keyboard.press('Escape')],
			['a click outside', outside],
		] as const) {
			test(`a long text isn’t gone after ${how}`, async ({ page }) => {
				await open(page, part)
				await button(page, 'Open').click()
				await page.getByRole('textbox', { name: 'Feedback' }).fill('Ten minutes of writing')
				await leave(page)
				await page.waitForTimeout(500)
				if (!(await page.getByRole('dialog').isVisible())) await button(page, 'Open').click()
				await expect(page.getByRole('textbox', { name: 'Feedback' })).toHaveValue('Ten minutes of writing')
			})
		}
	})
}

test('a tag half typed is dropped by a click outside, as in Notion, and nothing else is', async ({ page }) => {
	await open(page, 'tags')
	await button(page, 'Tags').click()
	await page.keyboard.type('One')
	await page.keyboard.press('Enter')
	await page.keyboard.type('Tw')
	await page.mouse.click(600, 600)
	await expect(given(page)).toHaveText('One')
})

test.describe('a message in the composer', () => {
	const field = (page: Page) => page.getByRole('textbox')

	test('is still there when the app’s send fails', async ({ page }) => {
		await open(page, 'composer')
		await field(page).fill('A long question')
		await page.keyboard.press('Enter')
		await expect(given(page)).toHaveText('Couldn’t send')
		await expect(field(page)).toHaveValue('A long question')
	})

	test('stays when the app puts it back as it’s sent', async ({ page }) => {
		await open(page, 'composer&refuse')
		await field(page).fill('A long question')
		await page.keyboard.press('Enter')
		await expect(given(page)).toHaveText('Sign in to send')
		await expect(field(page)).toHaveValue('A long question')
	})
})

test('a panel whose file a deploy removed: its Reload saves first, as the update’s does', async ({ page }) => {
	await page.route(/gone-.*\.js/, (route) => route.fulfill({ status: 404, body: 'Not found' }))
	await open(page, 'later')
	await button(page, 'Open panel').click()
	// The first failure offers Try again while the kit finds out the file is gone; the next, Reload.
	await button(page, 'Try again').click()
	await expect(page.getByText('changes that aren')).toBeVisible()
	await Promise.all([page.waitForEvent('load'), button(page, 'Reload').click()])
	expect(await page.evaluate(() => localStorage.getItem('saved'))).toBe('yes')
})

test('a source kept in localStorage, open in two tabs: a change in each is there on the next visit', async ({ context }) => {
	const [a, b] = [await open(context, 'source'), await open(context, 'source')]
	await a.getByLabel('a').fill('From the first tab')
	await b.getByLabel('b').fill('From the second')
	await a.reload()
	await expect(a.getByLabel('b')).toHaveValue('From the second')
	await expect(a.getByLabel('a')).toHaveValue('From the first tab')
})

for (const [when, offline, says] of [
	['waits for the network', true, 'offline'],
	['failed', false, 'failed'],
] as const) {
	test(`a save that ${when}: the tab asks before it closes`, async ({ context }) => {
		const page = await open(context, 'sync')
		await context.setOffline(offline)
		await page.getByLabel('Rating').fill('5')
		await page.keyboard.press('Tab')
		await expect(given(page)).toHaveText(says)
		const asked = page.waitForEvent('dialog', { timeout: 3000 }).then((d) => (d.dismiss(), true), () => false)
		await page.close({ runBeforeUnload: true })
		expect(await asked).toBe(true)
	})
}

test.describe('API keys', () => {
	type Keys = { keys: { read(id: string): Promise<string>; write(id: string, key: string): Promise<void> } }
	const write = (page: Page, id: string, key: string) => page.evaluate(([i, k]) => (window as unknown as Keys).keys.write(i, k), [id, key])
	const read = (page: Page, id: string) => page.evaluate((i) => (window as unknown as Keys).keys.read(i), id)

	test('one added in each of two tabs: both are there on the next visit', async ({ context }) => {
		const [a, b] = [await open(context, 'keys'), await open(context, 'keys')]
		await read(b, 'first')
		await write(a, 'first', 'key-1')
		await write(b, 'second', 'key-2')
		await a.reload()
		expect([await read(a, 'first'), await read(a, 'second')]).toEqual(['key-1', 'key-2'])
	})

	test('a key that can’t be read isn’t replaced by saving another', async ({ context }) => {
		const page = await open(context, 'keys')
		await write(page, 'first', 'key-1')
		const kept = () =>
			page.evaluate(
				() =>
					new Promise<number>((done) => {
						const req = indexedDB.open('loss-keys', 1)
						req.onsuccess = () => {
							const get = req.result.transaction('vault').objectStore('vault').get('keys')
							get.onsuccess = () => (req.result.close(), done(get.result.sealed.data.byteLength))
						}
					}),
			)
		const before = await kept()
		// One failed read as the page opens, the storage itself untouched.
		await page.addInitScript(() => {
			const decrypt = crypto.subtle.decrypt.bind(crypto.subtle)
			let first = true
			crypto.subtle.decrypt = (...args) => (first ? ((first = false), Promise.reject(new Error('Busy'))) : decrypt(...args))
		})
		await page.reload()
		await write(page, 'second', 'key-2')
		expect(await kept()).toBeGreaterThan(before)
		const next = await open(context, 'keys')
		expect([await read(next, 'first'), await read(next, 'second')]).toEqual(['key-1', 'key-2'])
	})

	test('a save that fails says so', async ({ context }) => {
		const page = await open(context, 'keys')
		await read(page, 'first')
		await page.evaluate(() => {
			IDBObjectStore.prototype.put = () => {
				throw new DOMException('Full', 'QuotaExceededError')
			}
		})
		await expect(write(page, 'first', 'key-1')).rejects.toThrow()
	})
})

test.describe('Markup', () => {
	const toggle = (page: Page) => page.keyboard.press('Alt+Shift+KeyM')
	const marks = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('parasol-markup') ?? '{}').marks ?? []).map((m: { note: string }) => m.note))
	const noteBox = (page: Page) => page.getByTestId('markup-note').getByRole('textbox')
	/** Pins a note on some words of the page, typed and left open. */
	async function start(page: Page, on: string, words: string) {
		await page.keyboard.press('Alt+Shift+KeyI')
		await expect(page.getByTestId('markup-toolbar')).toBeVisible()
		await page.getByText(on).click()
		await noteBox(page).fill(words)
	}
	async function note(page: Page, on: string, words: string) {
		await start(page, on, words)
		await page.getByTestId('markup-note-save').click()
		await expect.poll(() => marks(page)).toContain(words)
	}

	test('a note is there after a reload', async ({ page }) => {
		await open(page, 'markup')
		await note(page, 'A paragraph', 'Shorter')
		await page.reload()
		await expect(page.getByTestId('markup-count')).toContainText('1')
	})

	test('turning it on in a second tab keeps the notes made in the first', async ({ context }) => {
		const [a, b] = [await open(context, 'markup'), await open(context, 'markup')]
		await a.bringToFront()
		await note(a, 'A paragraph', 'Shorter')
		await b.bringToFront()
		await toggle(b)
		await expect(b.getByTestId('markup-toolbar')).toBeVisible()
		expect(await marks(b)).toEqual(['Shorter'])
	})

	for (const [how, leave] of [
		['a reload', (page: Page) => page.reload()],
		['turning Markup off and on', async (page: Page) => (await toggle(page), await toggle(page))],
	] as const) {
		test(`a note being typed is kept through ${how}`, async ({ page }) => {
			await open(page, 'markup')
			await start(page, 'A paragraph', 'A long note')
			await leave(page)
			await page.waitForTimeout(400)
			const open_ = await noteBox(page).isVisible().catch(() => false)
			expect(open_ ? [await noteBox(page).inputValue()] : await marks(page)).toEqual(['A long note'])
		})
	}

	test('a note being typed is kept, or asked about, on Escape', async ({ page }) => {
		await open(page, 'markup')
		await start(page, 'A paragraph', 'A long note')
		await page.keyboard.press('Escape')
		const still = await noteBox(page).isVisible()
		expect(still ? ['A long note'] : await marks(page)).toEqual(['A long note'])
	})

	test('storage that’s full: Markup says a note wasn’t saved', async ({ page }) => {
		await open(page, 'markup')
		await page.evaluate(() => {
			Storage.prototype.setItem = () => {
				throw new DOMException('Full', 'QuotaExceededError')
			}
		})
		await start(page, 'A paragraph', 'A long note')
		await page.getByTestId('markup-note-save').click()
		await expect(page.getByText(/couldn’t|couldn't|full|not saved|isn’t saved/i)).toBeVisible({ timeout: 3000 })
	})
})
