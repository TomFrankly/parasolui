/**
 * The museum data's files (`/__catalog/museum/<file>`, scripts/museum.mjs), each fetched once for
 * everything that reads it: the Collection page, the icon picker's Artworks, the sample pages. Each
 * caller gets its own copy, parsed from the one download. A failed fetch isn't kept: the next ask
 * tries again.
 */
export const MUSEUM = '/__catalog/museum'

/** What the data's tables hold: `{ rows }`, each row `{ id, values }`. */
export type MuseumTable<V> = { rows: { id: string; values: V }[] }

const texts = new Map<string, Promise<string>>()

export function museumJson<T>(file: string): Promise<T> {
	let text = texts.get(file)
	if (!text) {
		text = fetch(`${MUSEUM}/${file}`)
			.then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
			.catch((e) => {
				texts.delete(file)
				throw e
			})
		texts.set(file, text)
	}
	return text.then((t) => JSON.parse(t) as T)
}
