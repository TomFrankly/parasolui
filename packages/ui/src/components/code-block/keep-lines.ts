import type { CodeRun } from './highlight'

/** `next`, with each line that reads as it did before being the same array as in `last`, so nothing draws it again. */
export function keepLines(last: CodeRun[][], next: CodeRun[][]): CodeRun[][] {
	for (let i = Math.min(last.length, next.length) - 1; i >= 0; i--) {
		const was = last[i]
		const now = next[i]
		if (was.length === now.length && now.every((run, r) => run.text === was[r].text && run.cls === was[r].cls)) next[i] = was
	}
	return next
}
