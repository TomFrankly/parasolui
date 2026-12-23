/** What turns one text into another. No CodeMirror here: the plain text field shown when it fails to load uses this too. */

/** The one change that turns `a` into `b`: what lies between their common start and common end. */
export function textChange(a: string, b: string): { from: number; to: number; insert: string } {
	const max = Math.min(a.length, b.length)
	let start = 0
	while (start < max && a.charCodeAt(start) === b.charCodeAt(start)) start++
	let end = 0
	while (end < max - start && a.charCodeAt(a.length - 1 - end) === b.charCodeAt(b.length - 1 - end)) end++
	return { from: start, to: a.length - end, insert: b.slice(start, b.length - end) }
}
