/**
 * The last words before a tab closes, in a browser, against a built app (unsaved-app) that saves
 * through a slow worker: typed and closed at once, closed in the middle of a save, and reloaded,
 * they're there on the next visit. The unit tests cover what's kept and when it's applied; only a
 * browser closes a tab, and with it the worker, in the order an app meets.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { join } from 'node:path'
import { REPO, buildApp, removeBuild, serve } from './perf/first-load'

test.describe('typing just before the tab closes', () => {
	test.describe.configure({ timeout: 60_000 })
	let dist = ''
	let server: Awaited<ReturnType<typeof serve>>

	test.beforeAll(async () => {
		test.setTimeout(3 * 60_000)
		dist = await buildApp(join(REPO, 'apps/catalog/tests/unsaved-app'))
		server = await serve(dist)
	})
	test.afterAll(async () => {
		await server?.close()
		if (dist) removeBuild(dist)
	})

	const text = (page: Page) => page.locator('.ProseMirror')
	async function open(context: BrowserContext, by: string, page?: Page) {
		page ??= await context.newPage()
		await page.goto(`${server.url}?by=${by}`)
		await expect(text(page)).toBeVisible()
		return page
	}
	/** Closes the tab as a person does: its leave handlers run, and the browser may ask first. */
	async function close(page: Page) {
		const asked: string[] = []
		page.on('dialog', (d) => (asked.push(d.type()), d.accept()))
		await Promise.all([page.waitForEvent('close'), page.close({ runBeforeUnload: true })])
		expect(asked, 'the browser asked before closing').toEqual([])
	}
	const type = async (page: Page, words: string) => {
		await text(page).click()
		await page.keyboard.press('ControlOrMeta+End')
		await page.keyboard.type(words)
	}

	for (const by of ['source', 'queue', 'query']) {
		test(`${by}: it's there on the next visit`, async ({ context }) => {
			let page = await open(context, by)
			await type(page, 'First')
			await close(page)

			page = await open(context, by)
			await expect(text(page)).toHaveText('First')
			// In the middle of the worker's save.
			await type(page, ' second')
			await expect(page.getByTestId('state')).toHaveText('Saving')
			await type(page, ' third')
			await close(page)

			page = await open(context, by)
			await expect(text(page)).toHaveText('First second third')
			await type(page, ' fourth')
			await page.reload()
			await expect(text(page)).toHaveText('First second third fourth')

			// Saved for good: nothing is left aside, and what was isn't put back over it.
			await type(page, '!')
			await expect(page.getByTestId('state')).toHaveText('Saving')
			await expect(page.getByTestId('state')).toHaveText('Idle')
			await close(page)
			page = await open(context, by)
			await expect(text(page)).toHaveText('First second third fourth!')
			await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => !key.endsWith(':clock')))).toEqual([])
		})
	}
})
