import { describe, expect, it } from 'vitest'

import { formatDatePattern } from './format-date'

const made = new Map<string, Intl.DateTimeFormat>()

/** The fields as Intl gives them for the one date: the plain way, and the slow one. */
function reference(value: string, pattern: string[], timeZone: string | undefined): string {
	const date = new Date(value)
	const parts = (options: Intl.DateTimeFormatOptions) => {
		const all = { timeZone, hourCycle: 'h23' as const, ...options }
		const key = JSON.stringify(all)
		if (!made.has(key)) made.set(key, new Intl.DateTimeFormat('en-US', all))
		return Object.fromEntries(made.get(key)!.formatToParts(date).map(({ type, value }) => [type, value]))
	}
	const clock = parts({ year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
	const wall = Date.UTC(+clock.year, +clock.month - 1, +clock.day, +clock.hour % 24, +clock.minute, +clock.second, date.getUTCMilliseconds())
	const minutes = Math.round((wall - date.getTime()) / 60000)
	const two = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, '0')
	const fields: Record<string, () => string> = {
		yyyy: () => clock.year.padStart(4, '0'),
		MM: () => two(+clock.month),
		dd: () => two(+clock.day),
		HH: () => two(+clock.hour % 24),
		mm: () => clock.minute.padStart(2, '0'),
		ss: () => clock.second.padStart(2, '0'),
		MMM: () => parts({ month: 'short' }).month,
		MMMM: () => parts({ month: 'long' }).month,
		EEE: () => parts({ weekday: 'short' }).weekday,
		EEEE: () => parts({ weekday: 'long' }).weekday,
		z: () => parts({ timeZoneName: 'short' }).timeZoneName,
		ZZZZZ: () => `${minutes < 0 ? '-' : '+'}${two(minutes / 60)}:${two(minutes % 60)}`,
	}
	return pattern.map((field) => (fields[field] ? fields[field]() : field)).join('')
}

const ZONES = [undefined, 'UTC', 'America/New_York', 'Europe/London', 'Asia/Kolkata', 'Australia/Lord_Howe', 'Africa/Casablanca', 'Pacific/Apia', 'America/St_Johns']
const PATTERN = ['yyyy', '-', 'MM', '-', 'dd', ' ', 'HH', ':', 'mm', ':', 'ss', ' ', 'EEE', ' ', 'EEEE', ' ', 'MMM', ' ', 'MMMM', ' ', 'z', ' ', 'ZZZZZ']

describe('formatDatePattern', () => {
	it('gives what Intl gives for each date, in every zone and year', () => {
		let s = 3
		const random = () => (s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x80000000
		for (let i = 0; i < 1200; i++) {
			// A tenth are from before 1970, when many zones ran on the sun.
			const time = Math.floor(random() * 41e11) + (i % 10 ? 0 : -44e11)
			const value = new Date(time % 864e5 ? time : time + 1).toISOString()
			const zone = ZONES[i % ZONES.length]
			expect(formatDatePattern(value, PATTERN.join(''), zone), `${value} ${zone}`).toBe(reference(value, PATTERN, zone))
		}
	})

	it('is right to the minute on the days the clocks change', () => {
		for (const [zone, day] of [
			['America/New_York', '2024-03-10'],
			['America/New_York', '2024-11-03'],
			['Europe/London', '2024-03-31'],
			['Australia/Lord_Howe', '2024-04-06'],
			['Pacific/Apia', '2011-12-30'],
			['Africa/Casablanca', '2024-04-14'],
		]) {
			const start = Date.parse(`${day}T00:00:00Z`)
			for (let minute = -600; minute < 2000; minute += 10) {
				const value = new Date(start + minute * 60000 + 1).toISOString()
				expect(formatDatePattern(value, PATTERN.join(''), zone), `${value} ${zone}`).toBe(reference(value, PATTERN, zone))
			}
		}
	})

	it('says the same about a bad zone or pattern each time', () => {
		for (let i = 0; i < 2; i++) {
			expect(() => formatDatePattern('2024-01-01', 'yyyy', 'Nowhere/Town')).toThrow('Nowhere/Town is not a time zone. Use an IANA name')
			expect(() => formatDatePattern('2024-01-01', "yyyy 'at", 'UTC')).toThrow("This pattern has an unclosed '.")
			// The field that can't be read comes first, so it's the one named.
			expect(() => formatDatePattern('2024-01-01', "yyyy b 'at", 'UTC')).toThrow('Unknown date field "b".')
			expect(() => formatDatePattern('someday', "b'", 'UTC')).toThrow('That date is not valid.')
			expect(formatDatePattern('2024-01-01', "yyyy 'o''clock' d")).toBe("2024 o'clock 1")
		}
	})

	it('makes no formatter for a pattern of numbers and names after the first, in however many zones', () => {
		const zones = [undefined, 'Asia/Tokyo', ...Intl.supportedValuesOf('timeZone')]
		const all = (day: number) => {
			for (const zone of zones) formatDatePattern(new Date(Date.UTC(2020, 0, day, 5, 6, 7)).toISOString(), 'EEEE, MMMM d, yyyy h:mm a ZZZZZ', zone)
		}
		all(1)
		const Original = Intl.DateTimeFormat
		let made = 0
		Intl.DateTimeFormat = new Proxy(Original, { construct: (target, args) => (made++, Reflect.construct(target, args)) })
		try {
			for (const day of [1, 2, 40, 400]) all(day)
		} finally {
			Intl.DateTimeFormat = Original
		}
		expect(made).toBe(0)
	})

	it("follows the zone Intl names, whatever Date's own clock says", () => {
		const read = () => formatDatePattern('2024-01-01T05:07:00.000Z', 'yyyy-MM-dd HH:mm z')
		const before = read()
		const { resolvedOptions } = Intl.DateTimeFormat.prototype
		const { getHours } = Date.prototype
		try {
			for (const [timeZone, text] of [['Asia/Tokyo', '2024-01-01 14:07 GMT+9'], ['America/New_York', '2024-01-01 00:07 EST']]) {
				Intl.DateTimeFormat.prototype.resolvedOptions = function () {
					return { ...resolvedOptions.call(this), timeZone }
				}
				expect(read()).toBe(text)
			}
			Intl.DateTimeFormat.prototype.resolvedOptions = resolvedOptions
			Date.prototype.getHours = () => 3
			expect(read()).toBe(before)
		} finally {
			Intl.DateTimeFormat.prototype.resolvedOptions = resolvedOptions
			Date.prototype.getHours = getHours
		}
		expect(read()).toBe(before)
	})

	it("throws what Intl throws for a day past the calendar's end", () => {
		for (const field of ['EEE', 'EEEE', 'MMM', 'MMMM', 'eeee']) {
			expect(() => formatDatePattern('+275760-09-12T20:00:00.000Z', field, '+05:30'), field).toThrow(RangeError)
			expect(() => formatDatePattern('+275760-09-12T20:00:00.000Z', field, 'Asia/Kolkata'), field).toThrow(RangeError)
		}
		expect(formatDatePattern('+275760-09-12T20:00:00.000Z', 'EEEE', 'UTC')).toBe('Friday')
	})
})
