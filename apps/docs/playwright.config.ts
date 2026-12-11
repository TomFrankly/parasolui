import { defineConfig } from '@playwright/test'

// Edit mode is the dev server's, so these run against it: started here unless one is running on PORT.
const port = Number(process.env.PORT) || 5357

export default defineConfig({
	testDir: 'tests',
	timeout: process.env.CI ? 45_000 : 30_000,
	forbidOnly: !!process.env.CI,
	// The specs write to docs/ and put each file back, so they run one at a time.
	workers: 1,
	reporter: process.env.CI ? [['github'], ['line']] : 'list',
	use: { baseURL: `http://localhost:${port}`, viewport: { width: 1280, height: 800 }, headless: true },
	webServer: {
		command: `npx vite --port ${port} --strictPort`,
		url: `http://localhost:${port}/docs/`,
		reuseExistingServer: !process.env.CI,
		timeout: 60_000,
	},
})
