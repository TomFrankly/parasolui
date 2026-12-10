import { expect, test, type Page } from '@playwright/test'
import { countBlankFrames } from './views-helpers'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const WORKS = 8
const STEPS = 6
const IMAGE_DELAY_MS = 400
const MEDIA = '/__catalog/museum/media'
const coverOf = (index: number) => `${MEDIA}/w${index}.png`

function work(index: number) {
	const image = { src: coverOf(index), thumb: `${MEDIA}/w${index}-thumb.png`, width: 1, height: 1, title: `Work ${index}`, page: '', source: '', credit: { name: '', license: 'CC0' } }
	const values = { name: `Work ${index}`, image, artist: null, department: 'department:paintings', tags: [], date: null, year: 1800 + index, medium: null, classification: null, culture: null, dimensions: null, creditLine: null, accession: null, link: '', pictures: 1 }
	return { id: `w${index}`, values }
}

/** The Collection page over a few works whose pictures arrive slowly. */
async function slowCollection(page: Page) {
	await page.route('**/__catalog/museum/artworks.json', (route) => route.fulfill({ json: { rows: Array.from({ length: WORKS }, (_, index) => work(index)) } }))
	await page.route('**/__catalog/museum/departments.json', (route) => route.fulfill({ json: { rows: [{ id: 'paintings', values: { name: 'Paintings' } }] } }))
	await page.route(/__catalog\/museum\/(artists|tags)\.json/, (route) => route.fulfill({ json: { rows: [] } }))
	await page.route(`**${MEDIA}/**`, async (route) => {
		await new Promise((done) => setTimeout(done, IMAGE_DELAY_MS))
		await route.fulfill({ body: PNG, contentType: 'image/png' })
	})
	await page.goto('/#/collection')
	await page.evaluate(() => localStorage.removeItem('parasol-catalog:museum-views'))
	await page.reload()
}

for (const openIn of ['side', 'center', 'page'] as const) {
	test(`stepping quickly through pages never shows an empty cover (${openIn})`, async ({ page }) => {
		await slowCollection(page)
		await page.getByTestId('settings-toggle').click()
		await page.getByTestId('settings-layout').click()
		await page.getByTestId('layout-open-in').click()
		await page.getByTestId(`layout-open-in-${openIn}`).click()
		await page.getByTestId('settings-toggle').click()

		const first = page.locator('[data-cell][data-row="w0"][data-field="name"]')
		await first.hover()
		await first.getByTestId('open-row').click()
		const cover = page.getByTestId('item-page').getByTestId('page-hero-img')
		await expect(cover).toHaveJSProperty('complete', true)

		const stop = await countBlankFrames(page, '[data-testid="item-page"] [data-testid="page-hero-img"]')
		for (let step = 0; step < STEPS; step++) await page.getByTestId('page-next').click()
		await expect(cover).toHaveAttribute('src', coverOf(STEPS))
		await expect(cover).toHaveJSProperty('complete', true)
		const frames = await stop()
		expect(frames.all).toBeGreaterThan(STEPS)
		expect(frames.blank).toBe(0)
	})
}
