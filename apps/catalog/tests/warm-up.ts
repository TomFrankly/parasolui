// Opens the data views once before any test: a dev server compiles a page the first time it's asked
// for, and on a CI machine that took longer than the first tests wait.
import { chromium, type FullConfig } from '@playwright/test'

export default async function warmUp(config: FullConfig) {
	const browser = await chromium.launch()
	try {
		const page = await browser.newPage({ baseURL: config.projects[0].use.baseURL })
		await page.goto('/#/views')
		await page.getByTestId('table').waitFor({ timeout: 90_000 })
	} finally {
		await browser.close()
	}
}
