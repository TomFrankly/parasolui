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

/** A finger pulling the drawer down by its handle: a mouse drag isn't what a phone sends. */
async function swipeDown(page: Page) {
	const handle = page.locator('[data-slot="drawer-handle"]')
	await handle.click({ trial: true }) // once it has slid in
	const box = (await handle.boundingBox())!
	const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
	const cdp = await page.context().newCDPSession(page)
	const touch = (type: string, at?: number) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: at === undefined ? [] : [{ x, y: at }] })
	await touch('touchStart', y)
	for (let i = 1; i <= 10; i++) await touch('touchMove', y + i * 30)
	await touch('touchEnd')
}

for (const part of ['dialog', 'drawer']) {
	test.describe(`typed in a ${part}`, () => {
		if (part === 'drawer') test.use({ hasTouch: true })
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

		const written = async (page: Page) => {
			await open(page, part)
			await button(page, 'Open').click()
			await page.getByRole('textbox', { name: 'Feedback' }).fill('Ten minutes of writing')
		}
		const asks = (page: Page) => page.getByTestId('discard-changes')

		for (const [how, leave] of [
			['Escape', (page: Page) => page.keyboard.press('Escape')],
			['a click outside', outside],
			['the browser’s Back', (page: Page) => page.goBack()],
			...(part === 'dialog' ? [['its close button', (page: Page) => button(page, 'Close').click()] as const] : [['a swipe down', swipeDown] as const]),
		] as const) {
			test(`a long text isn’t gone after ${how}`, async ({ page }) => {
				await written(page)
				for (let times = 0; times < 2; times++) {
					await leave(page)
					await expect(asks(page)).toContainText('Discard changes?')
					await expect(button(page, 'Keep editing')).toBeFocused()
					await page.keyboard.press('Enter')
					await expect(asks(page)).toHaveCount(0)
					await expect(page.getByRole('textbox', { name: 'Feedback' })).toHaveValue('Ten minutes of writing')
				}
				await leave(page)
				await asks(page).getByRole('button', { name: 'Discard' }).click()
				await expect(page.getByRole('dialog')).toHaveCount(0)
				expect(page.url()).toContain(`at=${part}`)
			})
		}

		test('sending it doesn’t ask, and Back then leaves the page as before', async ({ page }) => {
			await page.goto(`${server.url}?at=tags`)
			await written(page)
			await button(page, 'Send').click()
			await expect(page.getByRole('dialog')).toHaveCount(0)
			await expect(asks(page)).toHaveCount(0)
			await expect.poll(() => page.evaluate(() => history.state?.parasolLayers ?? [])).toEqual([])
			await page.goBack()
			await expect(page).toHaveURL(/at=tags/)
		})

		test('closing the tab asks while there’s something typed', async ({ page }) => {
			const asked: string[] = []
			page.on('dialog', (d) => (asked.push(d.type()), d.accept()))
			await written(page)
			await page.reload()
			await button(page, 'Open').click()
			await page.reload()
			expect(asked).toEqual(['beforeunload'])
		})
	})
}

test.describe('the browser’s Back over a page with something typed', () => {
	const asks = (page: Page) => page.getByTestId('discard-changes')
	const about = (page: Page) => page.getByRole('dialog', { name: 'About this page' })
	const edit = (page: Page) => page.getByRole('dialog', { name: 'Edit' })
	const note = (page: Page) => page.getByLabel('Note')
	async function typed(page: Page) {
		await page.goto(`${server.url}?at=tags`)
		await page.goto(`${server.url}?at=page`)
		await note(page).fill('Ten minutes of writing')
	}

	test('on a phone it closes the dialog and no more; leaving the page then asks', async ({ page }) => {
		await page.setViewportSize({ width: 393, height: 852 })
		const asked: string[] = []
		page.on('dialog', (d) => (asked.push(d.type()), d.accept()))
		await typed(page)
		await button(page, 'Details').click()
		await expect(about(page)).toBeVisible()
		await page.goBack()
		await expect(about(page)).toHaveCount(0)
		await expect(asks(page)).toHaveCount(0)
		await expect(note(page)).toHaveValue('Ten minutes of writing')
		expect(asked).toEqual([])
		await page.goBack()
		await expect(page).toHaveURL(/at=tags/)
		expect(asked).toEqual(['beforeunload'])
	})

	for (const width of [393, 1280]) {
		test(`with a dialog over one that holds something typed, it closes the top one, then asks (${width}px)`, async ({ page }) => {
			await page.setViewportSize({ width, height: 852 })
			page.on('dialog', (d) => d.accept())
			await typed(page)
			await button(page, 'Open').click()
			await page.getByLabel('Feedback').fill('Ten more')
			await edit(page).getByRole('button', { name: 'Details' }).click()
			await expect(about(page)).toBeVisible()
			await page.goBack()
			await expect(about(page)).toHaveCount(0)
			await expect(asks(page)).toHaveCount(0)
			for (let times = 0; times < 2; times++) {
				await page.goBack()
				await expect(asks(page)).toBeVisible()
				await button(page, 'Keep editing').click()
				await expect(asks(page)).toHaveCount(0)
				await expect(page.getByLabel('Feedback')).toHaveValue('Ten more')
			}
			await page.goBack()
			await asks(page).getByRole('button', { name: 'Discard' }).click()
			await expect(edit(page)).toHaveCount(0)
			await expect(note(page)).toHaveValue('Ten minutes of writing')
			await expect.poll(() => page.evaluate(() => history.state?.parasolLayers ?? [])).toEqual([])
			// Nothing of the dialogs' is left to step over.
			await page.goBack()
			await expect(page).toHaveURL(/at=tags/)
		})
	}
})

test.describe('typed in Settings', () => {
	// Settings save as they change, so there's nothing to ask about: whatever closes it, the last field typed in is kept.
	const ways: [string, (page: Page) => Promise<unknown>][] = [
		['a click outside', (page) => page.mouse.click(8, 8)],
		['its close button', (page) => page.getByRole('dialog').getByRole('button', { name: /^Close/ }).click()],
		['another page of settings', (page) => page.getByRole('button', { name: 'About' }).or(page.getByRole('tab', { name: 'About' })).first().click()],
		['Escape', (page) => page.keyboard.press('Escape')],
	]
	for (const [how, close] of ways)
		test(`is kept after ${how}`, async ({ page }) => {
			await open(page, 'settings')
			await button(page, 'Open').click()
			await page.getByRole('textbox', { name: 'Signature' }).fill('Best, Sam')
			await page.getByRole('textbox', { name: 'Workspace name' }).fill('New name')
			await close(page)
			await expect(given(page)).toHaveText('10 · New name · Best, Sam')
		})
})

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

	test('stays when the app turns it down', async ({ page }) => {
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
	await expect(page.getByText('your changes are saved first')).toBeVisible()
	await Promise.all([page.waitForEvent('load'), button(page, 'Reload').click()])
	expect(await page.evaluate(() => localStorage.getItem('saved'))).toBe('yes')
})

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
		await expect(write(page, 'second', 'key-2')).rejects.toThrow('couldn’t be read')
		expect(await kept()).toBe(before)
		await write(page, 'second', 'key-2')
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
