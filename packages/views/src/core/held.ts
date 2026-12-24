/**
 * What a value held when it was handed out, to tell whether it has been changed in place since. Laid
 * out flat, a list or an object as its kind, how many it has and what's in it: the text in it is
 * shared, so a long page's costs no more to keep than its shape.
 */
export type Held = readonly unknown[] | null | undefined

const LIST = Symbol('list')
const PLAIN = Symbol('plain')
/** The most parts looked at, unless asked for fewer. A bigger value isn't kept, and never said to hold still. */
const MOST = 200

/** Goes over a value's parts in order, until `take` says no. */
function each(v: unknown, take: (part: unknown) => boolean): boolean {
	if (typeof v !== 'object' || v === null) return take(v)
	if (Array.isArray(v)) {
		if (!take(LIST) || !take(v.length)) return false
		for (let i = 0; i < v.length; i++) if (!each(v[i], take)) return false
		return true
	}
	const of = Object.getPrototypeOf(v)
	// A class's own (a Date, a File) can change with nothing here to show for it.
	if (of !== Object.prototype && of !== null) return false
	const keys = Object.keys(v)
	if (!take(PLAIN) || !take(keys.length)) return false
	for (const key of keys) if (!take(key) || !each((v as Record<string, unknown>)[key], take)) return false
	return true
}

/** Undefined for a value with nothing in it to change, null for one too big to keep, or that can't be told. */
export function heldIn(v: unknown, most = MOST): Held {
	if (typeof v !== 'object' || v === null) return undefined
	const out: unknown[] = []
	return each(v, (part) => out.length < most && !!out.push(part)) ? out : null
}
/** Whether a value holds what it did. */
export function holdsStill(v: unknown, held: Held): boolean {
	if (!held) return held === undefined
	let i = 0
	return each(v, (part) => i < held.length && Object.is(part, held[i++])) && i === held.length
}
