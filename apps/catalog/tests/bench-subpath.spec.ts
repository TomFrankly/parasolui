/**
 * The bench as it's deployed (apps/bench/deploy/build.mjs), under a base path: the built site,
 * served as a static host serves it, with the fixture data in the `data` folder under the base
 * path. The base path here is not site.json's, so a different one in site.json is a config change
 * that this checks too. Every asset and data file loads from under the base path, a hash route
 * opens its page and survives a reload, the address without its `/` works, the landing page at the
 * root links to the app, and an unknown address is a 404.
 */
import { expect, test, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildSite } from '../../bench/deploy/build.mjs'
import { checkSite, readSite } from '../../bench/deploy/site.mjs'
import { REPO, removeBuild, serve } from './perf/first-load'

const BASE = '/nested/demo/'
const FIXTURE = join(REPO, 'apps/bench/fixture')

/** The fixture has no media files: a picture is asked for at the right address and isn't there. */
const isMedia = (path: string) => path.startsWith(`${BASE}data/media/`)

/** Records every request that failed (but those a navigation cancels) or wasn't under the base path (but the address without its `/`, which the host redirects). */
function watch(page: Page, origin: string) {
	const wrong: string[] = []
	// A navigation cancels what the last page was still fetching while idle (its later parts): not a wrong address.
	page.on('requestfailed', (r) => r.failure()?.errorText !== 'net::ERR_ABORTED' && wrong.push(`failed: ${r.url()}`))
	page.on('response', (r) => {
		if (r.status() >= 400 && !isMedia(new URL(r.url()).pathname)) wrong.push(`${r.status()}: ${r.url()}`)
	})
	page.on('request', (r) => {
		const url = new URL(r.url())
		if (url.origin === origin && !url.pathname.startsWith(BASE) && url.pathname !== BASE.slice(0, -1)) wrong.push(`outside ${BASE}: ${r.url()}`)
	})
	return wrong
}

const rows = (page: Page) => page.locator('[data-row-id]').first()

test.describe('the bench under a base path', () => {
	test.describe.configure({ timeout: 3 * 60_000 })
	let out = ''
	let server: Awaited<ReturnType<typeof serve>> | undefined
	test.beforeAll(async () => {
		test.setTimeout(3 * 60_000)
		out = mkdtempSync(join(tmpdir(), 'bench-site-'))
		await buildSite(checkSite({ ...readSite(), base: BASE }), { outDir: out, data: null })
		server = await serve(join(out, 'public'), FIXTURE, { dataAt: `${BASE}data/` })
	})
	test.afterAll(async () => {
		await server?.close()
		if (out) removeBuild(out)
	})

	test('loads its assets and data from under the base path, opens hash routes, and survives a reload', async ({ page }) => {
		const origin = new URL(server!.url).origin
		const wrong = watch(page, origin)
		await page.goto(`${origin}${BASE}`)
		await expect(rows(page)).toBeVisible()

		await page.goto(`${origin}${BASE}#/books`)
		await expect(page).toHaveURL(new RegExp(`${BASE}#/?books`))
		await expect(rows(page)).toBeVisible()
		const at = page.url()
		await page.reload()
		await expect(rows(page)).toBeVisible()
		expect(page.url()).toBe(at)

		// Every theme but Light and Dark is its own file, loaded when it's shown: each is served from under the base path.
		const sheets = await page.evaluate(async () => {
			const map = JSON.parse(document.getElementById('parasol-theme-sheets')?.textContent ?? '{}') as { sheets?: Record<string, string> }
			return Promise.all(Object.entries(map.sheets ?? {}).map(async ([id, url]) => ({ id, url, status: (await fetch(url)).status })))
		})
		expect(sheets.length).toBeGreaterThan(0)
		for (const { id, url, status } of sheets) expect([id, url.startsWith(`${BASE}assets/`), status]).toEqual([id, true, 200])

		// Without its `/`, the address is sent to the base path.
		await page.goto(`${origin}${BASE.slice(0, -1)}`)
		await expect(page).toHaveURL(`${origin}${BASE}`)
		await expect(rows(page)).toBeVisible()
		expect(wrong).toEqual([])
	})

	test('the landing page at the root links to the app, and an unknown address is a 404 that does too', async ({ page }) => {
		const origin = new URL(server!.url).origin
		await page.goto(`${origin}/`)
		await expect(page.getByRole('banner').getByRole('link', { name: 'Demo', exact: true })).toHaveAttribute('href', BASE)
		const missing = await page.goto(`${origin}${BASE}no/such/page`)
		expect(missing?.status()).toBe(404)
		await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
		await page.getByRole('link', { name: 'Open the demo' }).click()
		await expect(rows(page)).toBeVisible()
	})
})
