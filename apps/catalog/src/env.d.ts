/** parasol-check's findings in this repo (scripts/code-checks.mjs). */
declare module 'virtual:code-checks' {
	export type Place = { file: string; line: number; what: string }
	export type CodeChecks = { files: number; kit: boolean; baseline: string | null; byLint: Record<string, { failing: Place[]; baselined: Place[] }> }
	const data: CodeChecks
	export default data
}

/** The entries an example file also stands for, entry id → its file (scripts/example-also.mjs). */
declare module 'virtual:example-also' {
	const data: Record<string, string>
	export default data
}
