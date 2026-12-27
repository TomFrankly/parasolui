// Cover: the bar (Change, Reposition, ⋯ with Open large, Info, Remove), focal-point reposition
// with wheel zoom and the scrubbable zoom %, the picture picker (sources, card ⋯ menus, Look
// closer keeping the picker open) and the Info menu. Commons is mocked: no network.
import { expect, test, type Page } from '@playwright/test'
import { markKnown } from './known'

const COMMONS_REPLY = {
	query: {
		pages: [
			{
				title: 'File:Lindesnes_fyr.jpg',
				index: 0,
				imageinfo: [
					{
						url: 'https://upload.wikimedia.org/full.jpg',
						thumburl: 'https://upload.wikimedia.org/thumb/a/ab/Lindesnes_fyr.jpg/1920px-Lindesnes_fyr.jpg',
						descriptionurl: 'https://commons.wikimedia.org/wiki/File:Lindesnes_fyr.jpg',
						width: 4000,
						height: 3000,
						size: 2500000,
						mime: 'image/jpeg',
						extmetadata: { Artist: { value: 'Jane Doe' }, LicenseShortName: { value: 'CC BY-SA 4.0' } },
					},
				],
			},
		],
	},
}
// A 1×1 picture for every Commons image address.
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

async function mockCommons(page: Page) {
	await page.route('https://commons.wikimedia.org/w/api.php**', (r) => r.fulfill({ json: COMMONS_REPLY, headers: { 'access-control-allow-origin': '*' } }))
	await page.route('https://upload.wikimedia.org/**', (r) => r.fulfill({ body: PIXEL, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }))
}

test('the bar shows Change and Reposition, with Open large, Info and Remove under ⋯', async ({ page }) => {
	await page.goto('/#/solo/part:cover')
	const cover = page.getByTestId('cover')
	await cover.hover()
	const bar = page.getByTestId('cover-bar')
	await expect(bar).toHaveCSS('opacity', '1')
	await expect(bar.getByRole('button')).toHaveCount(3)
	await page.getByTestId('cover-bar-more').click()
	await expect(page.getByTestId('cover-bar-menu').getByRole('menuitem')).toHaveText([/Open large/, /Info/, /Remove/])
	await page.getByTestId('cover-bar-info').click()
	const info = page.getByTestId('cover-info')
	await expect(info).toBeVisible()
	await expect(info.getByTestId('cover-info-name')).toContainText('Lighthouse at dusk')
	await expect(info.getByTestId('cover-info-licence')).toContainText('CC0')
	await expect(info.getByTestId('cover-info-dimensions')).toContainText('1600 × 1000')
	await page.keyboard.press('Escape')
	await expect(info).toBeHidden()
	await cover.hover()
	await page.getByTestId('cover-bar-more').click()
	await page.getByTestId('cover-bar-remove').click()
	await expect(page.getByTestId('cover-value')).toHaveText('null')
})

type Box = { x: number; y: number; width: number; height: number }
/** Drags from the middle of `box` across a share of its width, in small steps. */
async function drag(page: Page, box: Box, by: number, axis: 'x' | 'y' = 'x', steps = 8) {
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.down()
	const [fx, fy] = axis === 'x' ? [0.5 + by, 0.5] : [0.5, 0.5 + by]
	await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy, { steps })
	await page.mouse.up()
}
const imgStyle = (page: Page) => page.getByTestId('cover-img').getAttribute('style')
const focusX = async (page: Page) => Number(/object-position: ([\d.]+)%/.exec((await imgStyle(page)) ?? '')![1])

test('Reposition: a drag moves the picture, the wheel and the zoom % zoom, Escape cancels and Enter saves', async ({ page }) => {
	await page.goto('/#/solo/part:cover')
	const cover = page.getByTestId('cover')
	await cover.hover()
	await page.getByTestId('cover-bar-reposition').click()
	const editor = page.getByTestId('cover-editor')
	await expect(editor).toBeFocused()
	const box = (await editor.boundingBox())!

	// A drag down then Escape: nothing is kept. (At 100% this wide picture moves only up and down.)
	await drag(page, box, 0.3, 'y')
	await page.keyboard.press('Escape')
	await expect(editor).toBeHidden()
	await expect(page.getByTestId('cover-value')).toContainText('"focus":[0.78,0.4]')

	await cover.hover()
	await page.getByTestId('cover-bar-reposition').click()
	// The wheel zooms in; then dragging the picture right shows more of its left: the focal point moves left of 0.78.
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.wheel(0, -200)
	const zoom = page.getByTestId('cover-zoom')
	await expect(zoom).not.toHaveText('100%')
	await drag(page, box, 0.3)
	// Dragging the zoom % changes it; a double-click puts it back to 100%.
	const z = (await zoom.boundingBox())!
	await page.mouse.move(z.x + z.width / 2, z.y + z.height / 2)
	await page.mouse.down()
	await page.mouse.move(z.x + z.width / 2 + 60, z.y + z.height / 2, { steps: 4 })
	await page.mouse.up()
	const scrubbed = Number((await zoom.textContent())!.replace('%', ''))
	expect(scrubbed).toBeGreaterThan(120)
	await zoom.dblclick()
	await expect(zoom).toHaveText('100%')
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.wheel(0, -200)
	await expect(zoom).not.toHaveText('100%')
	await editor.focus()
	await page.keyboard.press('Enter')
	await expect(editor).toBeHidden()
	const value = JSON.parse((await page.getByTestId('cover-value').textContent())!)
	expect(value.focus[0]).toBeLessThan(0.7)
	expect(value.zoom).toBeGreaterThan(1)
	// The card uses the same framing.
	await expect(page.getByTestId('cover-card-img')).toHaveAttribute('style', /transform: scale/)
})

test('Change: the picker searches the chosen source, cards have ⋯ menus, Look closer keeps it open, Select changes the cover', async ({ page }) => {
	await mockCommons(page)
	await page.goto('/#/solo/part:cover')
	await page.getByTestId('cover').hover()
	await page.getByTestId('cover-bar-change').click()
	const picker = page.getByTestId('cover-picker')
	await expect(picker).toBeVisible()
	// Gradients first (the kit's own source, painted on this device): every kind, searched by name or kind.
	const cards = picker.getByRole('option')
	await expect(cards).toHaveCount(16)
	await picker.getByRole('combobox').fill('liquid')
	await expect(cards).toHaveCount(4)
	await expect(cards.first()).toHaveAttribute('aria-label', 'Tide')

	// The rail lists the sources, then Upload and Link; Commons is one click.
	await expect(picker.getByRole('tab')).toHaveText(['Gradients', 'Commons', 'Cleveland', 'Upload'])
	await expect(page.getByTestId('cover-picker-body-source-gradients')).toHaveAttribute('aria-selected', 'true')
	await page.getByTestId('cover-picker-body-source-commons').click()
	await expect(cards).toHaveCount(1)
	await expect(cards.first()).toHaveAttribute('aria-label', 'Lindesnes fyr')

	// The card's ⋯ menu; right-click opens the same one.
	const menu = page.getByTestId('cover-picker-body-menu')
	await cards.first().hover()
	await page.getByTestId('cover-picker-body-more').click()
	await expect(menu.getByRole('menuitem')).toHaveText([
		/Look closer/,
		/Select/,
		/Copy image/,
		/Copy image URL/,
		/Copy attribution/,
		/Download/,
		/Open image in new tab/,
		/Open on Wikimedia Commons/,
	])
	await page.keyboard.press('Escape')
	await cards.first().click({ button: 'right' })
	await expect(menu.getByRole('menuitem').first()).toHaveText(/Look closer/)
	await menu.locator('[data-action="browse.look"]').click()
	await expect(page.locator('.media-lightbox.is-open')).toBeVisible()
	await page.keyboard.press('Escape')
	await expect(page.locator('.media-lightbox.is-open')).toHaveCount(0)
	await expect(picker).toBeVisible()

	// From the keyboard: Shift+F10 opens the active card's menu, and it closes back to the search field.
	await picker.getByRole('combobox').focus()
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('Shift+F10')
	await expect(menu).toBeVisible()
	await expect(menu.getByRole('menuitem').first()).toBeFocused()
	await page.keyboard.press('Escape')
	await expect(menu).toHaveCount(0)
	await expect(picker.getByRole('combobox')).toBeFocused()

	// Arrow to the card and Space looks closer too.
	await picker.getByRole('combobox').focus()
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('Space')
	await expect(page.locator('.media-lightbox.is-open')).toBeVisible()
	await page.locator('.media-lightbox').click({ position: { x: 5, y: 5 } })
	await expect(page.locator('.media-lightbox.is-open')).toHaveCount(0)
	await expect(picker).toBeVisible()

	await cards.first().click()
	await expect(picker).toBeHidden()
	await expect(page.getByTestId('cover-value')).toContainText('Lindesnes fyr')
	await page.getByTestId('cover').hover()
	await page.getByTestId('cover-bar-more').click()
	await page.getByTestId('cover-bar-info').click()
	await expect(page.getByTestId('cover-info-author')).toContainText('Jane Doe')
	await expect(page.getByTestId('cover-info-licence')).toContainText('CC BY-SA 4.0')
	await expect(page.getByTestId('cover-info-page')).toHaveText(/Open on Wikimedia Commons/)
})

/** Pastes text with focus where it is, as ⌘V would. */
const paste = (page: Page, text: string) =>
	page.evaluate((t) => {
		const data = new DataTransfer()
		data.setData('text/plain', t)
		;(document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
	}, text)

test('Upload takes a pasted Commons file page URL, with its credit', async ({ page }) => {
	await mockCommons(page)
	await page.goto('/#/solo/part:picturepicker')
	await page.getByTestId('picture-picker-tab-upload').click()
	await expect(page.getByTestId('picture-picker-drop')).toContainText(/paste an image or image URL with (⌘V|Ctrl\+V)/)
	await expect(page.getByTestId('picture-picker-choose')).toBeVisible()
	await paste(page, 'https://commons.wikimedia.org/wiki/File:Lindesnes_fyr.jpg')
	await expect(page.getByTestId('picker-picked')).toHaveText('Picked: Lindesnes fyr')
	await paste(page, 'ftp://nope')
	await expect(page.getByTestId('picture-picker-upload-error')).toContainText('https://')
	// With focus left on the page, a paste still reaches Upload.
	await page.locator('body').click({ position: { x: 2, y: 2 } })
	await paste(page, 'not a link')
	await expect(page.getByTestId('picture-picker-upload-error')).toHaveText('Paste an image or an image URL')
})

test('Upload with no onupload keeps a picture as a data URL, and turns away an SVG and a page named .png', async ({ page }) => {
	await page.goto('/#/solo/part:picturepicker')
	await page.getByTestId('picture-picker-tab-upload').click()
	await expect(page.getByTestId('picture-picker')).toContainText('Supported formats: JPG, PNG, WebP, GIF, up to 1 MB')
	const file = page.getByTestId('picture-picker-file')
	await file.setInputFiles({ name: 'drawing.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>') })
	await expect(page.getByTestId('picture-picker-upload-error')).toContainText('“drawing.svg” can’t be added here')
	await file.setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('<!doctype html><script>parent.ran = 1</script>') })
	await expect(page.getByTestId('picture-picker-upload-error')).toContainText('“photo.png”')
	await expect(page.getByTestId('picker-picked')).toHaveText('Picked: nothing yet')
	// A real PNG: kept in the page itself, so it's there after a reload (an object URL wouldn't be).
	await file.setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PIXEL })
	await expect(page.getByTestId('picker-picked')).toHaveText('Picked: cover.png')
	await expect(page.getByTestId('picker-picked')).toHaveAttribute('data-src', `data:image/png;base64,${PIXEL.toString('base64')}`)
})

test('the picker\'s View Options picks a layout, closes, and is kept; Masonry shows each picture at its own shape', async ({ page }) => {
	// Three Commons pictures: wide, tall and square.
	const shapes: [number, number][] = [[4000, 2000], [2000, 4000], [3000, 3000]]
	const reply = {
		query: {
			pages: shapes.map(([width, height], index) => {
				const p = structuredClone(COMMONS_REPLY.query.pages[0])
				p.title = `File:Shape_${index}.jpg`
				p.index = index
				Object.assign(p.imageinfo[0], { width, height, thumburl: `https://upload.wikimedia.org/thumb/${index}.jpg` })
				return p
			}),
		},
	}
	await page.route('https://commons.wikimedia.org/w/api.php**', (r) => r.fulfill({ json: reply, headers: { 'access-control-allow-origin': '*' } }))
	await page.route('https://upload.wikimedia.org/**', (r) => r.fulfill({ body: PIXEL, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }))
	await page.goto('/#/solo/part:picturepicker')
	await page.getByRole('tab', { name: 'Commons' }).click()
	await expect(page.locator('.parasol-source-tile')).toHaveCount(3)
	const heights = () => page.locator('.parasol-source-tile').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)))
	// Cards of one shape at first.
	expect(new Set(await heights()).size).toBe(1)

	await page.getByTestId('picture-picker-views').click()
	const menu = page.getByTestId('picture-picker-views-menu')
	await expect(menu.getByRole('menuitemradio')).toHaveText(['Landscape (4:3)', 'Wide (16:9)', 'Square (1:1)', 'Portrait (3:4)', 'Masonry'])
	await expect(menu.getByRole('menuitemradio', { name: 'Landscape (4:3)' })).toHaveAttribute('aria-checked', 'true')
	await menu.getByRole('menuitemradio', { name: 'Masonry' }).click()
	await expect(menu).toBeHidden()
	const [wide, tall, square] = await heights()
	expect(wide).toBeLessThan(square)
	expect(square).toBeLessThan(tall)

	// Kept on this device: it opens in Masonry again.
	await page.reload()
	await page.getByRole('tab', { name: 'Commons' }).click()
	await page.getByTestId('picture-picker-views').click()
	await expect(page.getByTestId('picture-picker-views-menu').getByRole('menuitemradio', { name: 'Masonry' })).toHaveAttribute('aria-checked', 'true')
})

/** Waits until the example's cover is saved (kept.ts), empty or not. */
async function kept(page: Page, empty = false) {
	await expect
		.poll(() =>
			page.evaluate(
				() =>
					new Promise<unknown>((done) => {
						const req = indexedDB.open('parasol-catalog')
						req.onsuccess = () => {
							const get = req.result.transaction('kept').objectStore('kept').get('example-cover')
							get.onsuccess = () => done(get.result ?? 'none')
						}
					}),
			),
		)
		.toMatchObject(empty ? { picture: null } : { picture: { title: 'Lighthouse at dusk' } })
}

test('the example keeps its cover after a reload, and stays empty once removed', async ({ page }) => {
	await page.goto('/#/solo/part:cover')
	const cover = page.getByTestId('cover')
	await cover.hover()
	await page.getByTestId('cover-bar-reposition').click()
	const box = (await page.getByTestId('cover-editor').boundingBox())!
	await drag(page, box, 0.3, 'y')
	await page.keyboard.press('Enter')
	const value = await page.getByTestId('cover-value').textContent()
	expect(value).not.toContain('"focus":[0.78,0.4]')
	await kept(page)
	await page.reload()
	await expect(page.getByTestId('cover-value')).toHaveText(value!)

	await page.getByTestId('cover').hover()
	await page.getByTestId('cover-bar-more').click()
	await page.getByTestId('cover-bar-remove').click()
	await expect(page.getByTestId('cover-value')).toHaveText('null')
	await kept(page, true)
	await page.reload()
	await expect(page.getByTestId('cover-value')).toHaveText('null')
})

test('Reposition, zoomed in: a click glides the focal point to what was clicked, a drag follows from its first pixel, a press never let go of doesn’t stop the next drag, and zooming mid-drag doesn’t jump', async ({ page }) => {
	await page.goto('/#/solo/part:cover')
	await page.getByTestId('cover').hover()
	await page.getByTestId('cover-bar-reposition').click()
	const editor = page.getByTestId('cover-editor')
	const box = (await editor.boundingBox())!
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -200)
	await expect(page.getByTestId('cover-zoom')).not.toHaveText('100%')
	const start = await focusX(page)

	// A click a quarter of the way in: the focal point goes left, eased (the picture has the glide class).
	await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.5)
	await expect(page.getByTestId('cover-img')).toHaveClass(/glide/)
	expect(await focusX(page)).toBeLessThan(start)

	// A drag moves from its first pixels, without the glide.
	const before = await focusX(page)
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.down()
	await page.mouse.move(box.x + box.width / 2 + 2, box.y + box.height / 2)
	expect(await focusX(page)).not.toBe(before)
	await expect(page.getByTestId('cover-img')).not.toHaveClass(/glide/)
	await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 6 })
	await page.mouse.up()
	const dragged = await focusX(page)
	expect(dragged).toBeGreaterThan(before)

	// A press whose release the editor never sees (a menu took it), then a real drag: it still moves.
	await editor.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', button: 0, clientX: box.x + 10, clientY: box.y + 10, isPrimary: false })
	await drag(page, box, 0.2)
	expect(await focusX(page)).toBeLessThan(dragged)
	await expect(page.getByTestId('cover-zoom')).not.toHaveText('100%')

	// Zooming mid-drag carries on from where the picture is: no jump.
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
	await page.mouse.down()
	await page.mouse.move(box.x + box.width * 0.55, box.y + box.height / 2, { steps: 4 })
	const mid = await focusX(page)
	await page.mouse.wheel(0, -100)
	await page.mouse.move(box.x + box.width * 0.56, box.y + box.height / 2)
	await page.mouse.up()
	expect(Math.abs((await focusX(page)) - mid)).toBeLessThan(3)
})

markKnown()
