/**
 * Ways a browser could take what a person typed that only a browser shows: a tab that crashes, two tabs
 * open at once, requests cancelled by a reload, storage that's full, and the back-forward cache. Against the
 * built app of unsaved.spec.ts. A test that fails here is a real loss.
 */
import { chromium, expect, test, webkit, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { REPO, buildApp, removeBuild, serve } from './perf/first-load'

test.describe('what a person typed', () => {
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
	const name = (page: Page) => page.getByLabel('Name', { exact: true })
	async function open(context: BrowserContext, query: string) {
		const page = await context.newPage()
		await page.goto(`${server.url}?by=${query}`)
		await expect(text(page)).toBeVisible()
		return page
	}
	const type = async (page: Page, words: string, delay = 0) => {
		await text(page).click()
		await page.keyboard.press('ControlOrMeta+End')
		await page.keyboard.type(words, { delay })
	}

	/** A database over HTTP. `hold`: requests to save wait, and one whose page went away is never applied. */
	async function database() {
		const kept: { name: string; body: unknown } = { name: 'One', body: null }
		const at = { hold: false, delay: [] as number[] }
		const http: Server = createServer(async (req, res) => {
			let body = ''
			for await (const part of req) body += part
			const done = (value: unknown) => (res.setHeader('access-control-allow-origin', '*'), res.end(JSON.stringify(value)))
			if (req.url === '/read') return done(kept)
			let gone = false
			res.on('close', () => (gone = !res.writableEnded))
			const ms = at.delay.shift()
			if (ms) await new Promise((r) => setTimeout(r, ms))
			while (at.hold && !gone) await new Promise((r) => setTimeout(r, 20))
			if (gone) return
			Object.assign(kept, { [req.url!.slice(1)]: JSON.parse(body) })
			done({})
		})
		await new Promise<void>((r) => http.listen(0, '127.0.0.1', r))
		return { kept, at, url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, close: () => (http.closeAllConnections(), http.close()) }
	}

	for (const by of ['source', 'queue'])
		test(`${by}: ten seconds of typing without a pause is saved when the tab crashes`, async ({ context }) => {
			const page = await open(context, by)
			await type(page, 'abcdefghij'.repeat(7), 150)
			const cdp = await context.newCDPSession(page)
			void cdp.send('Page.crash').catch(() => {})
			await page.waitForEvent('crash')
			const next = await open(context, by)
			expect((await text(next).innerText()).length).toBeGreaterThan(30)
		})

	test('two tabs in localStorage: a page typed in one survives a name typed in the other', async ({ context }) => {
		const a = await open(context, 'local')
		const b = await open(context, 'local')
		await type(a, 'An hour of work')
		await expect.poll(() => a.evaluate(() => localStorage.getItem('local') ?? '')).toContain('An hour of work')
		await name(b).fill('Renamed')
		await name(b).press('Tab')
		const next = await open(context, 'local')
		await expect(name(next)).toHaveValue('Renamed')
		await expect(text(next)).toHaveText('An hour of work')
	})

	test('two tabs through a worker: the same', async ({ context }) => {
		const a = await open(context, 'source')
		const b = await open(context, 'source')
		await type(a, 'An hour of work')
		await expect(a.getByTestId('state')).toHaveText('Saving')
		await expect(a.getByTestId('state')).toHaveText('Idle')
		await type(b, 'x')
		await expect(b.getByTestId('state')).toHaveText('Saving')
		await expect(b.getByTestId('state')).toHaveText('Idle')
		await expect(text(await open(context, 'source'))).toContainText('An hour of work')
	})

	for (const [browser, engine] of [['Chromium', chromium], ['WebKit', webkit]] as const)
		for (const what of ['name', 'page'] as const)
			test(`${browser}: a ${what} whose request a reload cancels is there on the next visit`, async () => {
				const db = await database()
				let b: Browser | undefined
				try {
					b = await engine.launch()
					const context = await b.newContext()
					const page = await open(context, `http&db=${encodeURIComponent(db.url)}`)
					db.at.hold = true
					if (what === 'name') {
						await name(page).fill('Last words')
						await name(page).press('Tab')
					} else await type(page, 'Last words')
					await page.waitForTimeout(1300) // The request is out.
					await page.evaluate(() => location.reload())
					await page.waitForTimeout(1000)
					db.at.hold = false
					await expect(text(page)).toBeVisible()
					await expect.poll(() => JSON.stringify(db.kept)).toContain('Last words')
				} finally {
					await b?.close()
					db.close()
				}
			})

	test('a slow request for a page doesn’t end up over the newer one', async ({ context }) => {
		const db = await database()
		try {
			const page = await open(context, `http&db=${encodeURIComponent(db.url)}`)
			db.at.delay = [4000]
			await type(page, 'First')
			await page.waitForTimeout(1300)
			await type(page, ' and second')
			await page.waitForTimeout(5000)
			expect(JSON.stringify(db.kept.body)).toContain('First and second')
		} finally {
			db.close()
		}
	})

	for (const pause of [0, 1000])
	test(`with storage full, closing ${pause} ms after the last key asks before the text is lost`, async ({ context }) => {
		const page = await open(context, 'queue')
		await page.evaluate(() => {
			for (let n = 1 << 20; n; n >>= 1)
				try {
					for (let i = 0; ; i++) localStorage.setItem(`fill ${n} ${i}`, 'x'.repeat(n))
				} catch {}
		})
		// A worker that never answers: the text stays unsaved however long the pause.
		if (pause) await page.evaluate(() => (Worker.prototype.postMessage = () => {}))
		await type(page, 'Last words')
		await page.waitForTimeout(pause)
		const asked = page.waitForEvent('dialog')
		void page.close({ runBeforeUnload: true })
		const dialog = await asked
		expect(dialog.type()).toBe('beforeunload')
		await dialog.dismiss()
	})

	for (const [when, offline, says] of [
		['waits for the network', true, 'offline'],
		['failed', false, 'failed'],
	] as const)
		test(`a SyncTracker's save that ${when}: the tab asks before it closes`, async ({ context }) => {
			const page = await open(context, 'sync')
			await context.setOffline(offline)
			await name(page).fill('Renamed')
			await name(page).press('Tab')
			await expect(page.getByTestId('state')).toHaveText(says)
			const asked = page.waitForEvent('dialog')
			void page.close({ runBeforeUnload: true })
			await (await asked).dismiss()
		})

	test('leaving for another page and going back, typing goes on and nothing older comes back', async () => {
		const browser = await chromium.launch({ ignoreDefaultArgs: ['--disable-back-forward-cache'] })
		try {
			const context = await browser.newContext()
			const page = await open(context, 'local')
			await type(page, 'Before')
			await page.evaluate(() => addEventListener('pageshow', (e) => ((window as unknown as { back: boolean }).back = e.persisted)))
			await page.goto(`${server.url}missing`)
			await page.goBack()
			const restored = await page.evaluate(() => (window as unknown as { back?: boolean }).back)
			test.info().annotations.push({ type: 'restored from the cache', description: String(restored) })
			await expect(text(page)).toHaveText('Before')
			await type(page, ' and after')
			await page.waitForTimeout(600)
			await page.close()
			await expect(text(await open(context, 'local'))).toHaveText('Before and after')
		} finally {
			await browser.close()
		}
	})
})
