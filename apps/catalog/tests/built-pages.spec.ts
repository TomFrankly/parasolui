/**
 * Every page main.ts draws, in the catalog as it's built: the catalog itself, with and without a
 * draft of token edits kept from the last visit, an example alone, the views at size and the
 * editor on a long page. Each but the first is a chunk that imports from the entry's own, so it
 * never loads if the entry waits for it at its top level. The dev server has no chunks and draws
 * them all the same, so the specs that run on it can't tell.
 */
import { expect, test, type Page } from '@playwright/test'
import { join } from 'node:path'
import { REPO, buildApp, removeBuild, serve } from './perf/first-load'

const DRAFT = JSON.stringify({ edits: { 'radius.6|primitive/radius.json': { path: 'radius.6', file: 'primitive/radius.json', value: '7px' } } })
const home = (page: Page) => page.getByRole('button', { name: /^Draft/ })
const PAGES: { name: string; at: string; draft?: boolean; shows: (page: Page) => ReturnType<Page['locator']> }[] = [
	{ name: 'the catalog', at: '', shows: home },
	{ name: 'the catalog with a draft', at: '', draft: true, shows: home },
	{ name: 'an example alone', at: '#/solo/part:dialog', shows: (page) => page.getByTestId('solo').getByRole('button', { name: 'Rename flow' }) },
	{ name: 'the views at size', at: '#/perf?rows=50', shows: (page) => page.locator('[data-row-id]').first() },
	{ name: 'the editor on a long page', at: '#/editor-bench?blocks=50', shows: (page) => page.locator('.ProseMirror').first() },
]

// One test, so the build is made once and every page that stays blank is listed.
test('every page draws in a production build', async ({ browser }) => {
	test.setTimeout(5 * 60_000)
	const dist = await buildApp(join(REPO, 'apps/catalog'))
	const server = await serve(dist)
	try {
		for (const { name, at, draft, shows } of PAGES) {
			const page = await browser.newPage()
			if (draft) await page.addInitScript((d) => localStorage.setItem('parasol-catalog:draft', d), DRAFT)
			await page.goto(`${server.url}${at}`)
			await expect.soft(shows(page), name).toBeVisible({ timeout: 15_000 })
			await page.close()
		}
	} finally {
		await server.close()
		removeBuild(dist)
	}
})
