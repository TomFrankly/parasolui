/**
 * A rough order for many texts, by each character's place on its own. The locale's compare is exact
 * and slow, and a sort asks it some 15 times a value; of texts already nearly in order, about once.
 * What comes out must still be sorted by the real compare, which decides: a rough order that's off
 * costs time, never a wrong place.
 */

/** From this many texts on it's faster: fewer don't pay for the characters' places. */
export const ROUGH_FROM = 20_000
/** The characters whose places are asked of the compare (Latin); any other goes by its code. */
const LATIN = 0x250
/** How much of a text counts. */
const LONG = 40
const ZERO = 48
const NINE = 57

let places: { compare: (a: string, b: string) => number; at: Uint16Array } | null = null
/** Each Latin character's place, from 1; 0 for one the compare doesn't see. */
function placesBy(compare: (a: string, b: string) => number): Uint16Array {
	if (places?.compare === compare) return places.at
	const at = new Uint16Array(LATIN)
	const chars = Array.from(at, (_, c) => String.fromCharCode(c)).sort(compare)
	let place = 0
	let last = ''
	for (const c of chars) {
		if (compare(c, last) !== 0) place++
		at[c.charCodeAt(0)] = place
		last = c
	}
	places = { compare, at }
	return at
}

/** `list` in the rough order of its texts, numbers in them by their size. */
export function roughly(list: readonly number[], textOf: (x: number) => string, compare: (a: string, b: string) => number): number[] {
	const at = placesBy(compare)
	const digits = at[ZERO]
	const key = new Uint16Array(LONG + 5)
	const keys = list.map((x, i) => {
		const s = textOf(x)
		let n = 0
		for (let k = 0; k < s.length && n < LONG; k++) {
			const c = s.charCodeAt(k)
			if (c < ZERO || c > NINE) {
				const p = c < LATIN ? at[c] : c + LONG
				if (p) key[n++] = p > digits ? p + LONG : p
				continue
			}
			// A number: how many digits it has, then those.
			let from = k
			while (s.charCodeAt(from) === ZERO) from++
			for (k = from; s.charCodeAt(k) >= ZERO && s.charCodeAt(k) <= NINE; ) k++
			key[n++] = digits + Math.min(k - from, LONG)
			for (let d = from; d < k && n < LONG; d++) key[n++] = s.charCodeAt(d)
			k--
		}
		// Which text it is, after an end lower than any character.
		key[n] = 0
		key[n + 1] = Math.floor(i / 0x8000)
		key[n + 2] = i % 0x8000
		return String.fromCharCode.apply(null, key.subarray(0, n + 3) as unknown as number[])
	})
	keys.sort()
	return keys.map((k) => list[k.charCodeAt(k.length - 2) * 0x8000 + k.charCodeAt(k.length - 1)])
}
