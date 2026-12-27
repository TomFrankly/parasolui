import type { Reporter, TestCase } from 'vitest/node'

/** The part of its time limit a test may use before it's listed. */
const PART = 0.5

/** One line for a test that used over half of its time limit; null for any other (a skipped one has no time). */
export function nearLimit(name: string, took: number | undefined, limit: number | undefined): string | null {
	if (!took || !limit || took <= limit * PART) return null
	return `${name}: ${Math.round(took).toLocaleString('en-US')} ms of ${limit.toLocaleString('en-US')}`
}

/**
 * Lists, at the end of a run, each test that used over half of its time limit, so one that's getting
 * slow is seen before a busy machine takes it past the limit. It only warns: the run passes or fails
 * as it would without it.
 */
export function timeLimits(log: (text: string) => void = console.warn): Reporter {
	const near = new Map<string, string>()
	return {
		onTestCaseResult(test: TestCase) {
			const name = `${test.module.relativeModuleId} > ${test.fullName}`
			// Watch mode runs a test again: its last run is what counts.
			const line = nearLimit(name, test.diagnostic()?.duration, test.options.timeout)
			if (line) near.set(test.id, line)
			else near.delete(test.id)
		},
		onTestRunEnd() {
			if (!near.size) return
			log(`\nOver half of their time limit (make the test do less before giving it more time):\n${[...near.values()].map((line) => `  ${line}`).join('\n')}\n`)
		},
	}
}
