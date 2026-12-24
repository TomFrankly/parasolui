/**
 * A Map that starts over when it's full, for things worth making once: a page uses few patterns,
 * zones and formulas, but text from rows can ask for any number of them.
 */
export class Kept<T> {
	#made = new Map<string, T>()

	constructor(readonly most: number) {}

	/** What was made for this key, made now if it wasn't. Nothing is kept when `make` throws. */
	get(key: string, make: (key: string) => T): T {
		let value = this.#made.get(key)
		if (value === undefined) {
			value = make(key)
			if (this.#made.size >= this.most) this.#made.clear()
			this.#made.set(key, value)
		}
		return value
	}
}
