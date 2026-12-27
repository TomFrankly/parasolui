/**
 * Unicode date-field patterns (the same fields Intl uses).
 * yyyy is the calendar year. YYYY is the ISO week-year. D is the day of the year.
 * Text in single quotes is copied through. Names are English.
 */

import { storedCalendarDay } from './calendar-date'
import { Kept } from './kept'
import { QuietError } from './values'

const PATTERN_LIMIT = 200
const LOCALE = 'en-US'

export class FormatDateError extends QuietError {
	constructor(message: string) {
		super(message)
		this.name = 'FormatDateError'
	}
}

type Clock = {
	year: number
	month: number
	day: number
	hour: number
	minute: number
	second: number
	ms: number
	offsetMinutes: number
}

type Zone =
	/** The computer's own zone, whose name costs more to ask for than the clock: only asked when it's shown. */
	| { kind: 'local' }
	| { kind: 'iana'; timeZone: string }
	| { kind: 'offset'; minutes: number; label: string }

const OFFSET =
	/^(?:(UTC|GMT)\s*)?([+-])(\d{1,2})(?::?(\d{2}))?$/i

function pad(value: number, width: number): string {
	return String(Math.abs(Math.trunc(value))).padStart(width, '0')
}

function ordinal(n: number): string {
	const teen = n % 100
	if (teen >= 11 && teen <= 13) return `${n}th`
	switch (n % 10) {
		case 1:
			return `${n}st`
		case 2:
			return `${n}nd`
		case 3:
			return `${n}rd`
		default:
			return `${n}th`
	}
}

function localZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

/** Room for every zone there is, twice over. */
const ZONES = 1000

/** What a zone's text names, or why it isn't one. */
const zones = new Kept<Zone | FormatDateError>(ZONES)

function resolveZone(input: string | undefined): Zone {
	const trimmed = input?.trim() ?? ''
	if (!trimmed) return { kind: 'local' }
	// No zone's name is this long, so it isn't worth keeping.
	if (trimmed.length > 100) return namedZone(trimmed)
	const zone = zones.get(trimmed, () => {
		try {
			return namedZone(trimmed)
		} catch (error) {
			if (error instanceof FormatDateError) return error
			throw error
		}
	})
	if (zone instanceof FormatDateError) throw new FormatDateError(zone.message)
	return zone
}

function namedZone(trimmed: string): Zone {
	if (/^(?:UTC|GMT|Z)$/i.test(trimmed)) return { kind: 'iana', timeZone: 'UTC' }
	try {
		Intl.DateTimeFormat(LOCALE, { timeZone: trimmed })
		return { kind: 'iana', timeZone: trimmed }
	} catch {
		/* an offset, or not a zone */
	}
	const match = OFFSET.exec(trimmed.replace(/\s+/g, ''))
	if (!match) {
		throw new FormatDateError(
			`${trimmed} is not a time zone. Use an IANA name, such as America/New_York, or an offset, such as UTC-5.`,
		)
	}
	const hours = Number(match[3])
	const mins = match[4] ? Number(match[4]) : 0
	if (hours > 14 || mins > 59) {
		throw new FormatDateError(`${trimmed} is not a time zone.`)
	}
	const sign = match[2] === '-' ? -1 : 1
	const minutes = sign * (hours * 60 + mins)
	const prefix = (match[1] || 'UTC').toUpperCase()
	const label = `${prefix}${match[2]}${hours}${mins ? `:${pad(mins, 2)}` : ''}`
	return { kind: 'offset', minutes, label }
}

const formatters = new Kept<Intl.DateTimeFormat>(ZONES)

/** Making a formatter costs far more than using one, and one takes about 3 KB. */
function formatter(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
	return formatters.get(timeZone + JSON.stringify(options), () => new Intl.DateTimeFormat(LOCALE, { timeZone, ...options }))
}

const CLOCK: Intl.DateTimeFormatOptions = {
	hourCycle: 'h23',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
}

const asUTC = (clock: Clock) => Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second, clock.ms)

/** The clock as Intl reads it: right for every date and zone, and slow. */
function readClock(date: Date, timeZone: string): Clock {
	const bag: Record<string, string> = {}
	for (const part of formatter(timeZone, CLOCK).formatToParts(date)) {
		if (part.type !== 'literal') bag[part.type] = part.value
	}
	let hour = Number(bag.hour)
	if (hour === 24) hour = 0
	const clock: Clock = {
		year: Number(bag.year),
		month: Number(bag.month),
		day: Number(bag.day),
		hour,
		minute: Number(bag.minute),
		second: Number(bag.second),
		ms: date.getUTCMilliseconds(),
		offsetMinutes: 0,
	}
	clock.offsetMinutes = Math.round((asUTC(clock) - date.getTime()) / 60000)
	return clock
}

/** The clock of a zone that is `seconds` from UTC at this moment. */
function shiftedClock(date: Date, seconds: number): Clock {
	const at = seconds ? new Date(date.getTime() + seconds * 1000) : date
	return {
		year: at.getUTCFullYear(),
		month: at.getUTCMonth() + 1,
		day: at.getUTCDate(),
		hour: at.getUTCHours(),
		minute: at.getUTCMinutes(),
		second: at.getUTCSeconds(),
		ms: at.getUTCMilliseconds(),
		offsetMinutes: Math.round(seconds / 60),
	}
}

const DAY = 86_400_000
/** 1970 to 2100, where clocks are kept by whole zones and not each town's sun. Other dates go through Intl. */
const DAYS = Date.UTC(2100, 0) / DAY
const modern = (date: Date) => date.getTime() >= 0 && date.getTime() < DAYS * DAY

/** A day's offset is kept as seconds from here, so 0 is a day not looked at yet. */
const LOOKED = 100_000
/** A day the clocks change on: each moment is asked for. */
const CHANGES = 1

/** Each zone's offset from UTC by day, in blocks of 128 days: a sheet's dates are in few of them. 2 MB at most. */
const offsets = new Kept<Int32Array>(3000)

function dayOffset(timeZone: string, day: number): number {
	const days = offsets.get(`${timeZone} ${day >> 7}`, () => new Int32Array(128))
	const at = day & 127
	if (!days[at]) {
		const offset = (time: number) => {
			const date = new Date(time)
			return (asUTC(readClock(date, timeZone)) - time) / 1000
		}
		const start = offset(day * DAY)
		days[at] = start === offset((day + 1) * DAY) ? LOOKED + start : CHANGES
	}
	return days[at]
}

function wallClock(date: Date, timeZone: string): Clock {
	// Intl counts years before 1 up from 1 again, and Date.UTC reads 0 to 99 as 1900 to 1999.
	if (timeZone === 'UTC' && date.getUTCFullYear() > 99) return shiftedClock(date, 0)
	if (!modern(date)) return readClock(date, timeZone)
	const offset = dayOffset(timeZone, Math.floor(date.getTime() / DAY))
	return offset === CHANGES ? readClock(date, timeZone) : shiftedClock(date, offset - LOOKED)
}

const GETTERS = ['getFullYear', 'getMonth', 'getDate', 'getHours', 'getMinutes', 'getSeconds', 'getMilliseconds'] as const

/** The browser's own functions, read at the first date: null when Date can't stand in for Intl. */
let own: { format: unknown; resolved: unknown; getters: unknown[] } | null | undefined

function readOwn(): typeof own {
	const isOwn = (value: unknown, name: string) =>
		new RegExp(`^function ${name}\\(\\)\\s*\\{\\s*\\[native code\\]\\s*\\}$`).test(Function.prototype.toString.call(value))
	const format = Intl.DateTimeFormat
	const resolved = format.prototype.resolvedOptions
	const getters = GETTERS.map((name) => Date.prototype[name])
	if (!isOwn(format, 'DateTimeFormat') || !isOwn(resolved, 'resolvedOptions') || !getters.every((getter, i) => isOwn(getter, GETTERS[i]))) return null
	try {
		// A computer that doesn't know its zone has a name for that, which Intl refuses.
		formatter(localZone(), CLOCK)
	} catch {
		return null
	}
	return { format, resolved, getters }
}

/** Whether Date's clock is in the zone Intl names: a test or a server that pretends to be in another replaces one of these. */
function dateHasZone(): boolean {
	if (own === undefined) own = readOwn()
	if (!own || own.format !== Intl.DateTimeFormat || own.resolved !== Intl.DateTimeFormat.prototype.resolvedOptions) return false
	for (let i = 0; i < GETTERS.length; i++) if (own.getters[i] !== Date.prototype[GETTERS[i]]) return false
	return true
}

function localClock(date: Date): Clock {
	if (!modern(date) || !dateHasZone()) return wallClock(date, localZone())
	const clock: Clock = {
		year: date.getFullYear(),
		month: date.getMonth() + 1,
		day: date.getDate(),
		hour: date.getHours(),
		minute: date.getMinutes(),
		second: date.getSeconds(),
		ms: date.getMilliseconds(),
		offsetMinutes: 0,
	}
	clock.offsetMinutes = Math.round((asUTC(clock) - date.getTime()) / 60000)
	return clock
}

function offsetClock(date: Date, minutes: number): Clock {
	const shifted = new Date(date.getTime() + minutes * 60000)
	const clock = wallClock(shifted, 'UTC')
	clock.offsetMinutes = minutes
	return clock
}

function clockFor(
	value: string,
	zone: Zone,
	calendar: ReturnType<typeof storedCalendarDay>,
): { clock: Clock; zoneDate: Date; stamp: Date } {
	const instant = new Date(value)
	if (Number.isNaN(instant.getTime())) {
		throw new FormatDateError('That date is not valid.')
	}
	const probe =
		calendar ?
			new Date(Date.UTC(calendar.year, calendar.month - 1, calendar.day, 12))
		:	instant
	const zoned =
		zone.kind === 'offset' ? offsetClock(probe, zone.minutes)
		: zone.kind === 'local' ? localClock(probe)
		: wallClock(probe, zone.timeZone)
	if (!calendar) return { clock: zoned, zoneDate: instant, stamp: instant }
	return {
		clock: {
			...zoned,
			year: calendar.year,
			month: calendar.month,
			day: calendar.day,
			hour: 0,
			minute: 0,
			second: 0,
			ms: 0,
		},
		zoneDate: probe,
		stamp: new Date(Date.UTC(calendar.year, calendar.month - 1, calendar.day)),
	}
}

function isoWeek(year: number, month: number, day: number): {
	week: number
	year: number
} {
	const date = new Date(Date.UTC(year, month - 1, day))
	const weekday = date.getUTCDay() || 7
	date.setUTCDate(date.getUTCDate() + 4 - weekday)
	const weekYear = date.getUTCFullYear()
	const start = new Date(Date.UTC(weekYear, 0, 1))
	const week = Math.ceil(
		((date.getTime() - start.getTime()) / 86400000 + 1) / 7,
	)
	return { week, year: weekYear }
}

function dayOfYear(year: number, month: number, day: number): number {
	const start = Date.UTC(year, 0, 1)
	const current = Date.UTC(year, month - 1, day)
	return Math.floor((current - start) / 86400000) + 1
}

function fieldPart(
	date: Date,
	timeZone: string,
	options: Intl.DateTimeFormatOptions,
	type: Intl.DateTimeFormatPartTypes,
): string {
	return formatter(timeZone, options).formatToParts(date).find((part) => part.type === type)?.value ?? ''
}

type NameWidth = 'short' | 'long' | 'narrow'
const names: Record<string, string[]> = {}

/** The month's or weekday's name. There are 7 and 12 of each, so they're asked for once. */
function nameOf(date: Date, field: 'month' | 'weekday', width: NameWidth): string {
	const list = (names[`${field} ${width}`] ??= Array.from({ length: field === 'month' ? 12 : 7 }, (_, i) =>
		// January 1, 2023 is a Sunday.
		formatter('UTC', { [field]: width }).format(field === 'month' ? Date.UTC(2023, i, 1) : Date.UTC(2023, 0, 1 + i)),
	))
	const name = list[field === 'month' ? date.getUTCMonth() : date.getUTCDay()]
	// A moment past the calendar's end has no name: Intl throws, in its own words.
	return name ?? formatter('UTC', { [field]: width }).format(date)
}

function offsetText(minutes: number, width: number): string {
	const sign = minutes < 0 ? '-' : '+'
	const abs = Math.abs(minutes)
	const hours = Math.floor(abs / 60)
	const mins = abs % 60
	if (width >= 5) return `${sign}${pad(hours, 2)}:${pad(mins, 2)}`
	if (width === 4) return `GMT${sign}${pad(hours, 2)}:${pad(mins, 2)}`
	return `${sign}${pad(hours, 2)}${pad(mins, 2)}`
}

function yearText(value: number, width: number): string {
	if (width === 2) return pad(value % 100, 2)
	return pad(value, width)
}

function render(
	token: string,
	clock: Clock,
	nameDate: Date,
	zoneDate: Date,
	stamp: Date,
	zone: Zone,
): string {
	const kind = token[0]
	const width = token.length
	switch (kind) {
		case 'y':
			return yearText(clock.year, width)
		case 'Y':
			return yearText(isoWeek(clock.year, clock.month, clock.day).year, width)
		case 'M':
		case 'L':
			if (width === 1) return String(clock.month)
			if (width === 2) return pad(clock.month, 2)
			if (width === 3) return nameOf(nameDate, 'month', 'short')
			if (width === 4) return nameOf(nameDate, 'month', 'long')
			if (width === 5) return nameOf(nameDate, 'month', 'narrow')
			break
		case 'd':
			return pad(clock.day, width)
		case 'D':
			return pad(dayOfYear(clock.year, clock.month, clock.day), width)
		case 'E':
			if (width <= 3) return nameOf(nameDate, 'weekday', 'short')
			if (width === 4) return nameOf(nameDate, 'weekday', 'long')
			if (width === 5) return nameOf(nameDate, 'weekday', 'narrow')
			break
		case 'e':
			if (width <= 2) {
				const local = nameDate.getUTCDay() + 1
				return width === 2 ? pad(local, 2) : String(local)
			}
			if (width === 3) return nameOf(nameDate, 'weekday', 'short')
			if (width === 4) return nameOf(nameDate, 'weekday', 'long')
			if (width === 5) return nameOf(nameDate, 'weekday', 'narrow')
			break
		case 'a':
			// AM or PM (a to aaaa), A or P (aaaaa), as in Unicode date patterns.
			if (width === 5) return clock.hour < 12 ? 'a' : 'p'
			return clock.hour < 12 ? 'AM' : 'PM'
		case 'h': {
			const hour = clock.hour % 12 || 12
			return width >= 2 ? pad(hour, 2) : String(hour)
		}
		case 'H':
			return width >= 2 ? pad(clock.hour, 2) : String(clock.hour)
		case 'K': {
			const hour = clock.hour % 12
			return width >= 2 ? pad(hour, 2) : String(hour)
		}
		case 'k': {
			const hour = clock.hour === 0 ? 24 : clock.hour
			return width >= 2 ? pad(hour, 2) : String(hour)
		}
		case 'm':
			return width >= 2 ? pad(clock.minute, 2) : String(clock.minute)
		case 's':
			return width >= 2 ? pad(clock.second, 2) : String(clock.second)
		case 'S': {
			const digits =
				width === 1 ? Math.floor(clock.ms / 100)
				: width === 2 ? Math.floor(clock.ms / 10)
				: clock.ms
			return pad(digits, Math.min(width, 3))
		}
		case 'Q': {
			const quarter = Math.floor((clock.month - 1) / 3) + 1
			if (width === 1) return String(quarter)
			if (width === 2) return pad(quarter, 2)
			if (width === 3) return `Q${quarter}`
			if (width === 4) return `${ordinal(quarter)} quarter`
			break
		}
		case 'w': {
			const { week } = isoWeek(clock.year, clock.month, clock.day)
			return width >= 2 ? pad(week, 2) : String(week)
		}
		case 'z':
			if (zone.kind === 'offset') return zone.label
			return fieldPart(
				zoneDate,
				zone.kind === 'local' ? localZone() : zone.timeZone,
				{
					year: 'numeric',
					timeZoneName: width >= 4 ? 'long' : 'short',
				},
				'timeZoneName',
			)
		case 'Z':
			if (width > 5) break
			return offsetText(clock.offsetMinutes, width)
		case 'X':
			return String(Math.floor(stamp.getTime() / 1000))
		case 'x':
			return String(stamp.getTime())
		case 'G':
			return fieldPart(
				nameDate,
				'UTC',
				{ year: 'numeric', era: width >= 4 ? 'long' : 'short' },
				'era',
			)
		default:
			throw new FormatDateError(`Unknown date field "${token}".`)
	}
	throw new FormatDateError(`Unknown date field "${token}".`)
}

/** A pattern read once: text to copy, and the fields between. `open` when a quote never closes. */
type Pattern = { parts: { field: boolean; text: string }[]; open: boolean }

const patterns = new Kept<Pattern>(200)

function readPattern(pattern: string): Pattern {
	const parts: Pattern['parts'] = []
	let i = 0
	while (i < pattern.length) {
		const ch = pattern[i]
		if (ch === "'") {
			let j = i + 1
			let literal = ''
			let closed = false
			while (j < pattern.length) {
				if (pattern[j] === "'") {
					if (pattern[j + 1] === "'") {
						literal += "'"
						j += 2
						continue
					}
					j += 1
					closed = true
					break
				}
				literal += pattern[j]
				j += 1
			}
			if (!closed) return { parts, open: true }
			parts.push({ field: false, text: literal })
			i = j
			continue
		}
		if (/[A-Za-z]/.test(ch)) {
			let j = i + 1
			while (j < pattern.length && pattern[j] === ch) j += 1
			parts.push({ field: true, text: pattern.slice(i, j) })
			i = j
			continue
		}
		parts.push({ field: false, text: ch })
		i += 1
	}
	return { parts, open: false }
}

function applyPattern(
	pattern: string,
	clock: Clock,
	zoneDate: Date,
	stamp: Date,
	zone: Zone,
): string {
	const nameDate = new Date(
		Date.UTC(
			clock.year,
			clock.month - 1,
			clock.day,
			clock.hour,
			clock.minute,
			clock.second,
		),
	)
	const { parts, open } = patterns.get(pattern, readPattern)
	let out = ''
	for (const { field, text } of parts) out += field ? render(text, clock, nameDate, zoneDate, stamp, zone) : text
	if (open) throw new FormatDateError("This pattern has an unclosed '.")
	return out
}

/** Format a stored formula date. `value` is the date's start string. */
export function formatDatePattern(
	value: string,
	pattern: string,
	timeZone?: string,
): string {
	if (pattern.length > PATTERN_LIMIT) {
		throw new FormatDateError('This date pattern is too long.')
	}
	const asked = Boolean(timeZone?.trim())
	const zone = resolveZone(timeZone)
	const calendar = storedCalendarDay(value)
	const effective =
		!asked && calendar ?
			({ kind: 'iana', timeZone: 'UTC' } satisfies Zone)
		:	zone
	const { clock, zoneDate, stamp } = clockFor(value, effective, calendar)
	return applyPattern(pattern, clock, zoneDate, stamp, effective)
}
