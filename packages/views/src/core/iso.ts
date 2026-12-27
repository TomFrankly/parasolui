/**
 * An ISO timestamp read by its digits: the common shape of a stored moment (`2026-03-08T09:59:07.120Z`),
 * which a sort or a filter over a date property reads for every distinct value. `Date.parse` costs ten
 * times as much. Anything else about it (a zone, no zone, a day that may not be on the calendar)
 * is for `Date` to say.
 */

/** Two digits of `s` as a number, NaN or out of range when they aren't. */
const two = (s: string, i: number) => {
	const a = s.charCodeAt(i) - 48
	const b = s.charCodeAt(i + 1) - 48
	return a >= 0 && a <= 9 && b >= 0 && b <= 9 ? a * 10 + b : NaN
}
/** Days from 1970-01-01 to a day of the Gregorian calendar. */
function daysTo(y: number, m: number, d: number): number {
	// Years from March, so the leap day is a year's last.
	const year = m <= 2 ? y - 1 : y
	const era = Math.floor(year / 400)
	const of = year - era * 400
	const day = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1
	return era * 146097 + of * 365 + Math.floor(of / 4) - Math.floor(of / 100) + day - 719468
}

/** The moment `s` names, in ms, when it is `YYYY-MM-DDTHH:mm`, seconds and up to three decimals of them optional, then `Z`, with a day every month has. NaN for any other text, which may still be a date. */
export function utcMoment(s: string): number {
	const n = s.length
	if (n < 17 || n > 24 || s.charCodeAt(n - 1) !== 90 || s.charCodeAt(10) !== 84) return NaN
	if (s.charCodeAt(4) !== 45 || s.charCodeAt(7) !== 45 || s.charCodeAt(13) !== 58) return NaN
	const y = two(s, 0) * 100 + two(s, 2)
	const m = two(s, 5)
	const d = two(s, 8)
	const h = two(s, 11)
	const min = two(s, 14)
	if (!(m >= 1 && m <= 12 && d >= 1 && d <= 28 && h <= 23 && min <= 59)) return NaN
	let ms = 0
	if (n > 17) {
		if (n < 20 || n === 21 || s.charCodeAt(16) !== 58) return NaN
		const sec = two(s, 17)
		if (!(sec <= 59)) return NaN
		ms = sec * 1000
		if (n > 20) {
			if (s.charCodeAt(19) !== 46) return NaN
			let unit = 100
			for (let i = 20; i < n - 1; i++, unit /= 10) {
				const c = s.charCodeAt(i) - 48
				if (!(c >= 0 && c <= 9)) return NaN
				ms += c * unit
			}
		}
	}
	return (daysTo(y, m, d) * 1440 + h * 60 + min) * 60000 + ms
}
