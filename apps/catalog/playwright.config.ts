import { defineConfig } from '@playwright/test'

// Runs against the dev server (the catalog's port, or PORT); starts one if none is running.
const base = `http://localhost:${process.env.PORT || 5330}`

export default defineConfig({
	testDir: 'tests',
	timeout: 20_000,
	use: { baseURL: base, viewport: { width: 1280, height: 800 } },
	webServer: { command: 'npm run dev', url: base, reuseExistingServer: true },
})
