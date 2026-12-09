import { defineConfig } from '@playwright/test'

// Runs against the dev server (the catalog's port, or PORT); starts one if none is running, and
// in CI always starts its own.
const port = process.env.PORT || 5330
const base = `http://localhost:${port}`
const ci = !!process.env.CI

// The specs in three tiers (.github/workflows/e2e.yml). `smoke` runs on every pull request:
// every example loads, passes axe, keeps its accessibility tree and follows its keyboard
// patterns. `rest` joins it on every push to main. `slow` (leaks, perf budgets, the editor
// bench) runs nightly. `npx playwright test` with no --project runs all three, each spec once.
const SMOKE = ['smoke', 'a11y', 'aria', 'patterns', 'landmarks', 'solo', 'layouts', 'tab-strip', 'qa-components']
const SLOW = ['leaks', 'perf', 'counts', 'editor-bench']
const files = (names: string[]) => names.map((n) => `**/${n}.spec.ts`)

export default defineConfig({
	testDir: 'tests',
	// CI runners are two to three times slower than a dev laptop.
	timeout: ci ? 45_000 : 20_000,
	forbidOnly: ci,
	retries: ci ? 1 : 0,
	reporter: ci ? [['github'], ['line'], ['html', { open: 'never' }]] : 'list',
	use: { baseURL: base, viewport: { width: 1280, height: 800 }, trace: ci ? 'retain-on-first-failure' : 'off' },
	projects: [
		// One test per example, each on a fresh page, so they spread over workers and shards one by one.
		{ name: 'smoke', testMatch: files(SMOKE), fullyParallel: true },
		{ name: 'rest', testIgnore: files([...SMOKE, ...SLOW]) },
		{ name: 'slow', testMatch: files(SLOW), fullyParallel: true },
	],
	webServer: { command: 'npm run dev', url: base, reuseExistingServer: !ci },
})
