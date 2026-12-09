import { expect, test } from '@playwright/test'
import { fixmeKnown } from './fixme'

// The page editor on long pages: opens `#/editor-bench` at 1k blocks (and 5k and 20k with
// EDITOR_BENCH=1), runs its steps and prints the times (median / 95th percentile, ms). The budgets
// are loose, there to catch a step that turns quadratic again, not to time this machine:
//
//   EDITOR_BENCH=1 PORT=5391 npx playwright test tests/editor-bench.spec.ts
//
// EDITOR_BENCH_MOVES sets the pointer moves per step (40 keeps 20k under the time limit),
// EDITOR_BENCH_CV=1 turns on content-visibility for the page's blocks, EDITOR_BENCH_SHELL=1 opens the
// page in PageShell with its table of contents, and EDITOR_BENCH_PICTURES=50 spreads that
// many pictures through it.

const SIZES = process.env.EDITOR_BENCH ? [1000, 5000, 20000] : [1000]
/**
 * Per step, the most its median may take on a page of 1k blocks. Typing and the pointer may grow
 * with a quarter of the page's size; Enter with the page (the browser lays the page out again after
 * a new block: that was most of it when measured), never faster.
 */
const BUDGET_1K: Record<string, number> = { first: 16, type: 16, frame: 16, link: 16, enter: 24, hover: 4, drag: 8, box: 8 }
const GROWS_WITH_PAGE = new Set(['enter'])

type Timing = { median: number; p95: number }

for (const n of SIZES) {
	test(`${n} blocks`, async ({ page }) => {
		test.setTimeout(240_000)
		await page.goto(`/#/editor-bench?blocks=${n}&run=1${process.env.EDITOR_BENCH_MOVES ? `&moves=${process.env.EDITOR_BENCH_MOVES}` : ''}${process.env.EDITOR_BENCH_CV ? '&cv=1' : ''}${process.env.EDITOR_BENCH_SHELL ? '&shell=1' : ''}${process.env.EDITOR_BENCH_PICTURES ? `&pictures=${process.env.EDITOR_BENCH_PICTURES}` : ''}`)
		const done = await expect(page.getByTestId('editor-bench'))
			.toHaveAttribute('data-state', 'done', { timeout: 220_000 })
			.then(() => true, () => false)
		// What it timed, even when a step was too slow to finish.
		const steps = (await page.evaluate((size) => (window as unknown as { __editorBench?: Record<number, Record<string, Timing>> }).__editorBench?.[size] ?? {}, n)) as Record<string, Timing>
		console.log(`${n} blocks${done ? '' : ' (cut short)'}\n` + Object.entries(steps).map(([k, t]) => `  ${k.padEnd(6)} ${t.median} / ${t.p95}`).join('\n'))
		expect(done, 'every step finished').toBe(true)
		const scale = n / 1000
		for (const [step, ms] of Object.entries(BUDGET_1K)) if (steps[step]) expect(steps[step].median, step).toBeLessThan(ms * Math.max(1, GROWS_WITH_PAGE.has(step) ? scale : scale / 4))
	})
}

// Tests here that fail on main today, each with its issue (fixme.ts).
fixmeKnown()
