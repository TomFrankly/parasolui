/**
 * Keeps what a calendar draws from as it was where nothing about it changed. Every change to the
 * rows works the events shown out again; an event, a bar or a week that reads as it did stays the
 * same object, so only what changed is drawn again.
 */
import type { Bar, CalEvent, Slot } from './place'

/** `now`, each item that reads as it did (`same`) the one from `was`; `was` itself when they all do. */
export function keepSame<T>(was: readonly T[], now: readonly T[], idOf: (item: T) => string, same: (a: T, b: T) => boolean): readonly T[] {
	let byId: Map<string, T> | undefined
	let all = was.length === now.length
	const out = now.map((item, i) => {
		const id = idOf(item)
		let old: T | undefined = was[i]
		if (!old || idOf(old) !== id) old = (byId ??= new Map(was.map((w) => [idOf(w), w]))).get(id)
		const kept = old && same(old, item) ? old : item
		if (kept !== was[i]) all = false
		return kept
	})
	return all ? was : out
}

export const sameList = <T>(a: readonly T[], b: readonly T[]) => a === b || (a.length === b.length && a.every((x, i) => x === b[i]))

const ms = (d: Date | null | undefined) => d?.getTime()

export const keepEvents = (was: readonly CalEvent[], now: readonly CalEvent[]) =>
	keepSame(was, now, (e) => e.id, (a, b) => a.start === b.start && a.end === b.end && ms(a.time) === ms(b.time) && ms(a.endTime) === ms(b.endTime))

/** A week laid again (layWeek), each bar that sits as it did in `was` the one from there. */
export const keepBars = <W extends { bars: Bar[] }>(was: { bars: Bar[] } | undefined, now: W): W => ({
	...now,
	bars: keepSame(was?.bars ?? [], now.bars, (b) => b.ev.id, (a, b) => a.ev === b.ev && a.col === b.col && a.span === b.span && a.lane === b.lane && a.before === b.before && a.after === b.after) as Bar[],
})

export const keepSlots = (was: readonly Slot[], now: readonly Slot[]) =>
	keepSame(was, now, (s) => s.ev.id, (a, b) => a.ev === b.ev && a.top === b.top && a.length === b.length && a.col === b.col && a.cols === b.cols)

/**
 * Remembers what was made for each place in a short list (the weeks shown) and what from: the same
 * again while every part of `from` is the same (===). `make` gets what the place had before.
 */
export function perPlace<T>(): (i: number, from: readonly unknown[], make: (was: T | undefined) => T) => T {
	const last: { from: readonly unknown[]; made: T }[] = []
	return (i, from, make) => {
		const was = last[i]
		if (was && was.from.length === from.length && was.from.every((x, k) => x === from[k])) return was.made
		const made = make(was?.made)
		last[i] = { from, made }
		return made
	}
}
