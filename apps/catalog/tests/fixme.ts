import { test } from '@playwright/test'

// Specs that fail on main today (on Linux in CI, and mostly on macOS too), each marked fixme
// with the issue that tracks it, so CI is green on everything else. Keyed by file and test
// title. When an issue is fixed, take its lines off and the tests run again.
// A spec file with an entry here calls fixmeKnown() once at the top level.
const KNOWN: Record<string, string> = {}

const add = (issue: string, file: string, titles: string[]) => {
	for (const t of titles) KNOWN[`${file} :: ${t}`] = issue
}

/** Marks this file's tests listed in KNOWN as fixme, naming the issue. */
export function fixmeKnown() {
	test.beforeEach(({}, info) => {
		const file = info.file.split(/[\\/]/).pop()
		const issue = KNOWN[`${file} :: ${info.title}`]
		test.fixme(!!issue, `fails on main today: ${issue}`)
	})
}

export { add as _add, KNOWN as _KNOWN }
