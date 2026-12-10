import type { FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { KNOWN, knownKey, knownMode } from './known'

/**
 * Reports on known.ts. Lists the known tests that passed and the tests that passed only on a
 * retry, to the console and to the GitHub step summary. With E2E_KNOWN_CHECK set (run it with
 * --list), fails if known.ts has a key that no test matches. With E2E_KNOWN=only the run passes
 * when only known tests failed: that run is a report, and a known failure is not news.
 */
export default class KnownReporter implements Reporter {
	private stale: string[] = []
	private tests = new Set<TestCase>()
	private knownPassed = new Set<string>()

	onBegin(_config: unknown, suite: Suite) {
		if (!process.env.E2E_KNOWN_CHECK) return
		const keys = new Set(suite.allTests().map((test) => knownKey(test.location.file, test.title)))
		this.stale = [...KNOWN.keys()].filter((key) => !keys.has(key))
	}

	onTestEnd(test: TestCase, result: TestResult) {
		this.tests.add(test)
		const key = knownKey(test.location.file, test.title)
		if (KNOWN.has(key) && result.status === 'passed') this.knownPassed.add(key)
	}

	onEnd(result: FullResult): { status?: FullResult['status'] } | void {
		const flaky = [...this.tests].filter((test) => test.outcome() === 'flaky').map((test) => knownKey(test.location.file, test.title))
		const known = [...this.knownPassed].map((key) => `${key} (${KNOWN.get(key)!.issue})`)
		const sections: [string, string[]][] = [
			['known.ts keys that match no test', this.stale],
			['Known tests that passed', known],
			['Passed only on a retry', flaky],
		]
		const text = sections
			.filter(([, list]) => list.length)
			.map(([heading, list]) => `### ${heading}\n\n${list.map((line) => `- ${line}`).join('\n')}\n`)
			.join('\n')
		if (text) {
			console.log(`\n${text}`)
			if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`)
		}
		if (flaky.length) {
			mkdirSync('test-results', { recursive: true })
			writeFileSync('test-results/flaky.txt', `${flaky.join('\n')}\n`)
		}
		if (this.stale.length) return { status: 'failed' }
		const unexpected = [...this.tests].filter((test) => test.outcome() === 'unexpected')
		const onlyKnown = unexpected.every((test) => KNOWN.has(knownKey(test.location.file, test.title)))
		if (knownMode === 'only' && result.status === 'failed' && onlyKnown) return { status: 'passed' }
	}
}
