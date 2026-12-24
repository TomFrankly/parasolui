/** What a date's text and a test against today depend on beside the date: the local day, and the clock's offset from UTC now, in winter and in summer. */
export function clockKey(now = new Date()): string {
	const y = now.getFullYear()
	return `${now.toDateString()} ${now.getTimezoneOffset()} ${new Date(y, 0, 1).getTimezoneOffset()} ${new Date(y, 6, 1).getTimezoneOffset()}`
}
