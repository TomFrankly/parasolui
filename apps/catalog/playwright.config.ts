import { defineConfig } from '@playwright/test'
import { knownGrep, knownMode } from './tests/known'

// Starts the dev server on PORT (or the catalog's port) unless one is running there.
const port = process.env.PORT || 5330
const base = `http://localhost:${port}`
const ci = !!process.env.CI

// Tiers for .github/workflows/e2e.yml; with no --project each spec runs once.
const A11Y = ['a11y']
const SMOKE = ['smoke', 'aria', 'patterns', 'landmarks', 'solo', 'layouts', 'tab-strip', 'qa-components', 'hover-uncovered', 'theme-files', 'scroll-lock', 'sidebar-edges']
const SLOW = ['leaks', 'perf', 'counts', 'editor-bench']
// Production builds measured on a slow network and CPU, one page at a time: nightly and `full-e2e`.
const LOAD = ['first-load', 'site-load', 'entry-js', 'load-rows']
const files = (names: string[]) => names.map((n) => `**/${n}.spec.ts`)

export default defineConfig({
	testDir: 'tests',
	globalSetup: './tests/warm-up.ts',
	// CI runners are two to three times slower than a dev laptop.
	timeout: ci ? 45_000 : 20_000,
	// The dev server sends the catalog as about a thousand files a load, 7 to 8 seconds on a CI runner:
	// a check right after a reload waits that long. Under the test's own time, so a miss still says what it missed.
	expect: { timeout: ci ? 15_000 : 5_000 },
	forbidOnly: ci,
	retries: ci ? 1 : 0,
	reporter: ci ? [['github'], ['line'], ['html', { open: 'never' }], ['./tests/known-reporter.ts']] : [['list'], ['./tests/known-reporter.ts']],
	grep: knownMode === 'only' ? knownGrep() : undefined,
	use: {
		baseURL: base,
		viewport: { width: 1280, height: 800 },
		// A missing element fails the test before the test's timeout does, which test.fail needs.
		actionTimeout: ci ? 15_000 : 8_000,
		trace: ci ? 'retain-on-first-failure' : 'off',
	},
	projects: [
		// One test per example, each on a fresh page, so they spread over workers and shards one by one.
		// An a11y test runs axe once per popup its example opens, so a big example takes longer.
		{ name: 'a11y', testMatch: files(A11Y), fullyParallel: true, timeout: ci ? 90_000 : 40_000 },
		{ name: 'smoke', testMatch: files(SMOKE), fullyParallel: true },
		// Test by test too, so a big spec spreads over shards instead of setting one shard's length. A
		// spec's beforeAll runs once in each worker that takes one of its tests.
		{ name: 'rest', testIgnore: files([...A11Y, ...SMOKE, ...SLOW, ...LOAD]), fullyParallel: true },
		{ name: 'slow', testMatch: files(SLOW), fullyParallel: true },
		{ name: 'load', testMatch: files(LOAD) },
	],
	webServer: { command: 'npm run dev', url: base, reuseExistingServer: !ci },
})
