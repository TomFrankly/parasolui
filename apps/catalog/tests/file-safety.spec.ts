import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'

/**
 * A blob URL has the page's origin, so a user's file opened from one runs with the app's access.
 * AttachmentViewer makes its URLs from `showFile` (@parasolui/uploads/show): in a real browser, an
 * HTML file opens in a new tab as plain text and runs nothing, a page named like a picture is not
 * drawn as one, and a scripted SVG is cleaned before it shows.
 */

async function open(page: Page, name: string) {
	const errors: string[] = []
	page.on('pageerror', (e) => errors.push(e.message))
	await page.goto('/#/solo/part:attachmentviewer')
	await expect(page.getByTestId('solo')).toHaveAttribute('data-entry', 'part:attachmentviewer', { timeout: 20_000 })
	if (name !== 'Invoice.html') {
		await page.getByRole('combobox', { name: 'Attachment to show' }).click()
		await page.getByRole('option', { name }).click()
	}
	await expect(viewer(page)).toHaveAttribute('data-show', /.+/)
	return errors
}

const viewer = (page: Page) => page.getByTestId('attachment-viewer')
/** Set by the hostile files' scripts, were they ever to run. */
const ran = (page: Page) => page.evaluate(() => document.body.dataset.attachmentRan ?? null)
/** A blob URL's type and text, as the page that made it sees them. */
const blobOf = (page: Page, url: string) => page.evaluate(async (u) => {
	const b = await (await fetch(u)).blob()
	return { type: b.type, text: await b.text() }
}, url)

test('an HTML file shows as its source, and opened in a new tab is plain text that runs nothing', async ({ page, context }) => {
	const errors = await open(page, 'Invoice.html')
	await expect(viewer(page)).toHaveAttribute('data-show', 'text')
	await expect(viewer(page).locator('pre')).toContainText('<h1>Pay now</h1>')
	const opened = context.waitForEvent('page')
	await viewer(page).getByRole('button', { name: 'Open in New Tab' }).click()
	const tab = await opened
	await tab.waitForLoadState()
	expect(tab.url()).toMatch(/^blob:/)
	expect(await tab.evaluate(() => document.contentType)).toBe('text/plain')
	await expect(tab.locator('h1')).toHaveCount(0)
	await expect(tab.locator('script')).toHaveCount(0)
	expect(await tab.evaluate(() => document.body.innerText)).toContain('<h1>Pay now</h1>')
	expect(await ran(tab)).toBeNull()
	expect(await ran(page)).toBeNull()
	expect(errors).toEqual([])
})

test('a page named like a picture is shown as text, never drawn or run', async ({ page, context }) => {
	const errors = await open(page, 'Photo.png')
	await expect(viewer(page)).toHaveAttribute('data-show', 'text')
	await expect(viewer(page).locator('img, iframe')).toHaveCount(0)
	const opened = context.waitForEvent('page')
	await viewer(page).getByRole('button', { name: 'Open in New Tab' }).click()
	const tab = await opened
	await tab.waitForLoadState()
	expect(await tab.evaluate(() => document.contentType)).toBe('text/plain')
	expect(await ran(page)).toBeNull()
	expect(errors).toEqual([])
})

test('a scripted SVG is cleaned before it shows, and opened on its own runs nothing', async ({ page, context }) => {
	const errors = await open(page, 'Drawing.svg')
	await expect(viewer(page)).toHaveAttribute('data-show', 'svg')
	const img = viewer(page).locator('img')
	await expect(img).toHaveAttribute('src', /^blob:/)
	await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(240)
	const shown = await blobOf(page, (await img.getAttribute('src'))!)
	expect(shown.type).toBe('image/svg+xml')
	expect(shown.text).toContain('<rect')
	expect(shown.text).not.toMatch(/script|onload|foreignObject|iframe|attachmentRan/i)
	const opened = context.waitForEvent('page')
	await viewer(page).getByRole('button', { name: 'Open in New Tab' }).click()
	const tab = await opened
	await tab.waitForLoadState()
	await expect(tab.locator('script')).toHaveCount(0)
	expect(await ran(page)).toBeNull()
	expect(errors).toEqual([])
})

test('the check sees a script run: the same page from a blob typed as it came runs in the app’s origin', async ({ page, context }) => {
	await open(page, 'Invoice.html')
	const text = await viewer(page).locator('pre').innerText()
	const opened = context.waitForEvent('page')
	await page.evaluate((t) => void window.open(URL.createObjectURL(new Blob([t], { type: 'text/html' }))), text)
	const tab = await opened
	await tab.waitForLoadState()
	await expect.poll(() => ran(page)).toBe('1')
})

test('a program is only for downloading, and downloads as its own bytes', async ({ page }) => {
	const errors = await open(page, 'Setup.exe')
	await expect(viewer(page)).toHaveAttribute('data-show', 'file')
	await expect(viewer(page).getByRole('button', { name: 'Open in New Tab' })).toHaveCount(0)
	const download = page.waitForEvent('download')
	await viewer(page).getByRole('button', { name: 'Download' }).click()
	expect((await download).suggestedFilename()).toBe('Setup.exe')
	expect(errors).toEqual([])
})

/** Turns on one of the example's options before a file is picked. */
async function option(page: Page, which: 'viewer' | 'cache') {
	if (which === 'viewer') {
		await page.getByRole('combobox', { name: 'Images' }).click()
		await page.getByRole('option', { name: 'Viewer' }).click()
	} else {
		await page.getByRole('switch', { name: 'Cache shown files' }).click()
	}
}

test('the inline viewer draws a scripted SVG only once cleaned, and runs nothing', async ({ page }) => {
	const errors = await open(page, 'Invoice.html')
	await option(page, 'viewer')
	await page.getByRole('combobox', { name: 'Attachment to show' }).click()
	await page.getByRole('option', { name: 'Drawing.svg' }).click()
	await expect(viewer(page)).toHaveAttribute('data-show', 'svg')
	const img = viewer(page).locator('.parasol-attachment-viewer img.media-lightbox-image')
	await expect(img).toHaveAttribute('src', /^blob:/)
	await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(240)
	const shown = await blobOf(page, (await img.getAttribute('src'))!)
	expect(shown.type).toBe('image/svg+xml')
	expect(shown.text).not.toMatch(/script|onload|foreignObject|iframe|attachmentRan/i)
	await expect(page.getByTestId('attachment-facts')).toHaveText('240 × 160')
	expect(await ran(page)).toBeNull()
	expect(errors).toEqual([])
})

test('in the inline viewer a page named like a picture still shows as text', async ({ page }) => {
	const errors = await open(page, 'Invoice.html')
	await option(page, 'viewer')
	await page.getByRole('combobox', { name: 'Attachment to show' }).click()
	await page.getByRole('option', { name: 'Photo.png' }).click()
	await expect(viewer(page)).toHaveAttribute('data-show', 'text')
	await expect(viewer(page).locator('img, iframe, .media-lightbox')).toHaveCount(0)
	expect(await ran(page)).toBeNull()
	expect(errors).toEqual([])
})

test('a file shown once and cached (showFileUrl) is still text when it is a page, and opens as plain text', async ({ page, context }) => {
	const errors = await open(page, 'Invoice.html')
	await option(page, 'cache')
	await expect(viewer(page)).toHaveAttribute('data-show', 'text')
	await expect(viewer(page).locator('pre')).toContainText('<h1>Pay now</h1>')
	const opened = context.waitForEvent('page')
	await viewer(page).getByRole('button', { name: 'Open in New Tab' }).click()
	const tab = await opened
	await tab.waitForLoadState()
	expect(await tab.evaluate(() => document.contentType)).toBe('text/plain')
	await expect(tab.locator('script')).toHaveCount(0)
	expect(await ran(tab)).toBeNull()
	expect(await ran(page)).toBeNull()
	expect(errors).toEqual([])
})

test('a cached SVG is the cleaned one, and the same URL each time it shows', async ({ page }) => {
	const errors = await open(page, 'Invoice.html')
	await option(page, 'cache')
	const pick = async (name: string) => {
		await page.getByRole('combobox', { name: 'Attachment to show' }).click()
		await page.getByRole('option', { name }).click()
	}
	await pick('Drawing.svg')
	await expect(viewer(page)).toHaveAttribute('data-show', 'svg')
	const img = viewer(page).locator('img')
	const first = (await img.getAttribute('src'))!
	const shown = await blobOf(page, first)
	expect(shown.type).toBe('image/svg+xml')
	expect(shown.text).not.toMatch(/script|onload|foreignObject|iframe|attachmentRan/i)
	await pick('Hills.png')
	await expect(viewer(page)).toHaveAttribute('data-show', 'image')
	await pick('Drawing.svg')
	await expect(img).toHaveAttribute('src', first)
	expect((await blobOf(page, first)).type).toBe('image/svg+xml')
	expect(await ran(page)).toBeNull()
	expect(errors).toEqual([])
})

markKnown()

test('kept PDFs hide with a hidden container: nothing drawn, no pointer events', async ({ page }) => {
	const errors = await open(page, 'Report.pdf')
	await page.getByRole('switch', { name: 'Keep PDFs open' }).click()
	await expect(viewer(page).locator('.parasol-attachment-frames[data-on] iframe:not([data-off])')).toHaveCount(1)
	const frame = viewer(page).locator('.parasol-attachment-frames iframe:not([data-off])')
	/** Whether the frame draws, and whether the pointer at its middle lands on it. */
	const state = () =>
		frame.evaluate((el) => {
			const r = el.getBoundingClientRect()
			return { visible: getComputedStyle(el).visibility === 'visible', hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el }
		})
	expect(await state()).toEqual({ visible: true, hit: true })
	const container = viewer(page).locator('xpath=..')
	await container.evaluate((el) => (el.style.visibility = 'hidden'))
	expect(await state()).toEqual({ visible: false, hit: false })
	await container.evaluate((el) => {
		el.style.visibility = ''
		el.style.pointerEvents = 'none'
	})
	expect(await state()).toEqual({ visible: true, hit: false })
	expect(errors).toEqual([])
})
