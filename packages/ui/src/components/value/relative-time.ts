/**
 * Relative times ("Just now", "5 minutes ago", "Yesterday 4:12 PM") and the one clock that keeps
 * them current (flourish 62, live-time). RelativeTime draws them; `relativeText` is the wording on
 * its own, for a place that only needs the words (a sentence, an export).
 */
import { createSubscriber } from 'svelte/reactivity'

/** How often a shown relative time is worked out again (ms). Its smallest step is a minute. */
export const RELATIVE_TICK_MS = 15_000

/** A moment (a Date, ms, or ISO text) or a whole day (`YYYY-MM-DD`). */
export type RelativeInput = Date | number | string

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/
const MIN = 60_000
const HOUR = 60 * MIN

/** The moment a value names (a whole day is its local midnight) and whether it's a whole day; null when it isn't a date. */
export function relativeMoment(value: RelativeInput): { at: number; day: boolean } | null {
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : { at: value.getTime(), day: false }
	if (typeof value === 'number') return Number.isFinite(value) ? { at: value, day: false } : null
	if (DAY_ONLY.test(value)) {
		const [y, m, d] = value.split('-').map(Number)
		return { at: new Date(y, m - 1, d).getTime(), day: true }
	}
	const at = Date.parse(value)
	return Number.isNaN(at) ? null : { at, day: false }
}

const capital = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1)
const midnight = (ms: number) => {
	const d = new Date(ms)
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
/** Whole calendar days from `now`'s day to `at`'s (negative: before), across clock changes. */
const daysBetween = (at: number, now: number) => Math.round((midnight(at) - midnight(now)) / (24 * HOUR))

/** The ways a moment is written, each one Intl.DateTimeFormat's options. */
const DATE_STYLES = {
	date: { month: 'short', day: 'numeric' },
	dateYear: { month: 'short', day: 'numeric', year: 'numeric' },
	time: { hour: 'numeric', minute: '2-digit' },
	weekday: { weekday: 'long' },
	fullDay: { dateStyle: 'full' },
	fullMoment: { dateStyle: 'full', timeStyle: 'short' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>
type DateStyle = keyof typeof DATE_STYLES

/** Locales whose formatters are kept; past this the least recently used locale's are let go. */
export const KEPT_LOCALES = 16
type LocaleFormats = { words?: Intl.RelativeTimeFormat; dates: Partial<Record<DateStyle, Intl.DateTimeFormat>> }
const kept = new Map<string | undefined, LocaleFormats>()

/** The formatters made for `locale` so far (a formatter costs far more to make than to use). */
function formatsFor(locale: string | undefined): LocaleFormats {
	const formats = kept.get(locale) ?? { dates: {} }
	kept.delete(locale)
	if (kept.size >= KEPT_LOCALES) kept.delete(kept.keys().next().value)
	kept.set(locale, formats)
	return formats
}

function wordsFor(locale: string | undefined): Intl.RelativeTimeFormat {
	const formats = formatsFor(locale)
	return (formats.words ??= new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }))
}

/** The UTC moment that reads as `at` does here: a kept UTC formatter then follows time zone changes. */
function localWallClock(at: number): number {
	const local = new Date(at)
	const wall = new Date(0)
	wall.setUTCFullYear(local.getFullYear(), local.getMonth(), local.getDate())
	wall.setUTCHours(local.getHours(), local.getMinutes(), local.getSeconds(), local.getMilliseconds())
	return wall.getTime()
}

/** `at` written in `style` in the current time zone. */
function formatDate(at: number, style: DateStyle, locale: string | undefined): string {
	const wall = localWallClock(at)
	// Past the Date range once shifted: a formatter for the current zone, which throws as it would.
	if (Number.isNaN(wall)) return new Intl.DateTimeFormat(locale, DATE_STYLES[style]).format(at)
	const formats = formatsFor(locale)
	const format = (formats.dates[style] ??= new Intl.DateTimeFormat(locale, { ...DATE_STYLES[style], timeZone: 'UTC' }))
	return format.format(wall)
}

/**
 * A value as words relative to `now`: "Just now", "5 minutes ago", "In 2 hours", "Yesterday 4:12 PM",
 * "Monday 9:00 AM", "Nov 12", "Nov 12, 2025". A whole day reads "Today", "Yesterday", "In 3 days",
 * "Nov 12". Empty for a value that isn't a date.
 */
export function relativeText(value: RelativeInput, now: number = Date.now(), locale?: string): string {
	const m = relativeMoment(value)
	if (!m) return ''
	const rtf = wordsFor(locale)
	const days = daysBetween(m.at, now)
	const date = (withYear: boolean) => formatDate(m.at, withYear ? 'dateYear' : 'date', locale)
	const otherYear = new Date(m.at).getFullYear() !== new Date(now).getFullYear()
	if (m.day) {
		if (Math.abs(days) <= 6) return capital(rtf.format(days, 'day'))
		return date(otherYear)
	}
	const diff = m.at - now
	const abs = Math.abs(diff)
	if (abs < 45_000) return 'Just now'
	if (abs < 45 * MIN) return capital(rtf.format(Math.round(diff / MIN) || Math.sign(diff), 'minute'))
	if (days === 0) return capital(rtf.format(Math.round(diff / HOUR) || Math.sign(diff), 'hour'))
	const time = formatDate(m.at, 'time', locale)
	if (Math.abs(days) === 1) return `${capital(rtf.format(days, 'day'))} ${time}`
	if (days < 0 && days >= -6) return `${formatDate(m.at, 'weekday', locale)} ${time}`
	return date(otherYear)
}

/** The value in full, for a tooltip: "Tuesday, November 24, 2026 at 4:12 PM" (a whole day without the time). */
export function exactTime(value: RelativeInput, locale?: string): string {
	const m = relativeMoment(value)
	if (!m) return ''
	return formatDate(m.at, m.day ? 'fullDay' : 'fullMoment', locale)
}

const subscribe = createSubscriber((update) => {
	const t = setInterval(update, RELATIVE_TICK_MS)
	return () => clearInterval(t)
})

/**
 * The one clock every relative time reads: `relativeClock.now` is the time now, and an effect or
 * template that reads it runs again every RELATIVE_TICK_MS while anything on screen reads it (one
 * timer for the whole page, gone when the last one unmounts).
 */
export const relativeClock = {
	get now(): number {
		subscribe()
		return Date.now()
	},
}
