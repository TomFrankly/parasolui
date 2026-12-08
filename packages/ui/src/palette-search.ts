/**
 * The command palette's search and its Recent list (desktop/CommandPalette.svelte).
 * Pure: unit tested in palette-search.test.ts.
 */

export type Searchable = {
	label: string
	group?: string
	aliases?: string[]
	/** More text the row is found by, as its name is, that is never shown (its name in another state). */
	also?: string
}
export type Found<T> = {
	item: T
	/** The alias that matched, when the name and group alone wouldn't have. */
	via?: string
	/** The letters of the name that matched, as [start, end) ranges, for drawing them bold. */
	marks?: [number, number][]
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Whether a word of `text` starts with `word`. */
const starts = (text: string, word: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(word)}`, 'u').test(text)
const wordChar = /[\p{L}\p{N}]/u
/** Where `word` sits in `text`: at the start of a word if it does anywhere, else first. -1 when it isn't there. */
function indexOfWord(text: string, word: string): number {
	for (let at = text.indexOf(word); at !== -1; at = text.indexOf(word, at + 1)) if (at === 0 || !wordChar.test(text[at - 1]!)) return at
	return text.indexOf(word)
}

/**
 * The letters of `word` in `name`, in order, as their positions ("mvf" in "move to flow": m, v, f),
 * or null. Letters may skip ahead inside a word, but a letter in a new word must be that word's
 * first, so "his" doesn't find "hide captions". Both are lower case already.
 */
export function fuzzyMatch(name: string, word: string): number[] | null {
	if (word.length < 2 || name.length > 200) return null
	const wordOf: number[] = []
	const isStart: boolean[] = []
	let w = -1
	for (let i = 0; i < name.length; i++) {
		const inWord = wordChar.test(name[i]!)
		isStart[i] = inWord && (i === 0 || !wordChar.test(name[i - 1]!))
		if (isStart[i]) w++
		wordOf[i] = inWord ? w : -1
	}
	const failed = new Set<string>()
	const go = (i: number, from: number, current: number): number[] | null => {
		if (i === word.length) return []
		const key = `${i},${from},${current}`
		if (failed.has(key)) return null
		for (let p = from; p < name.length; p++) {
			if (name[p] !== word[i]) continue
			if (wordOf[p] !== current && !isStart[p]) continue
			const rest = go(i + 1, p + 1, wordOf[p]!)
			if (rest) return [p, ...rest]
		}
		failed.add(key)
		return null
	}
	return go(0, 0, -2)
}

/** Positions and ranges as sorted, merged [start, end) ranges. */
function merge(spans: [number, number][]): [number, number][] {
	const out: [number, number][] = []
	for (const [a, b] of spans.sort((x, y) => x[0] - y[0])) {
		const last = out.at(-1)
		if (last && a <= last[1]) last[1] = Math.max(last[1], b)
		else out.push([a, b])
	}
	return out
}

/**
 * How well a row matches, best first (the match tiers of the search audit, 2026-10-29):
 * the name is the search; an alias is the search ("publish" finds Publish, then Go live, whose
 * keyword it is); the name starts with it; a later word of the name starts with each word,
 * or the search is the name's initials ("rm" Reader mode, "nw" New workflow); the name has it
 * inside a word; it is in the group, an alias or `also`; the name has its letters in order.
 */
export const TIER = { exact: 0, alias: 1, start: 2, word: 3, inside: 4, other: 5, fuzzy: 6 } as const
export type Tier = (typeof TIER)[keyof typeof TIER]

/** A word this short is found only where a word starts: one letter ("f" doesn't find Workflows) or two ("to" doesn't find History). */
const INSIDE_FROM = 3

/**
 * Where `word`'s letters are the name's initials, in order from the first word ("rm" in "reader
 * mode", "nw" in "new workflow", "ts" in "take a screenshot"), or null.
 */
export function initialsMatch(name: string, word: string): number[] | null {
	if (word.length < 2) return null
	const startsAt: number[] = []
	for (let i = 0; i < name.length; i++) if (wordChar.test(name[i]!) && (i === 0 || !wordChar.test(name[i - 1]!))) startsAt.push(i)
	if (startsAt.length < 2 || name[startsAt[0]!] !== word[0]) return null
	const got: number[] = []
	for (const p of startsAt) if (name[p] === word[got.length]) if (got.push(p) === word.length) return got
	return null
}

export type SearchOptions<T> = {
	/** Rows found by their name only (what's on a page), never by their group. */
	byName?: (item: T) => boolean
	/** How often a row was run (`useCounts`): of rows that match as well, the more used comes first. */
	uses?: (item: T) => number
	/** Rows that go after the others that match as well: a Settings page after the commands you can run. */
	after?: (item: T) => boolean
}

/**
 * Every word must be found: in the name, in the group (unless `byName` says the row is found by
 * its name only, as what's on a page is), in `also`, or at the start of a word of an alias. A word
 * under three letters is found only where a word starts (or as the name's initials). Rows rank by
 * `TIER`; inside a tier, rows marked `after` go last, then fuzzy rows whose letters start more of
 * the name's words come first, then the more used (`uses`), then the given order. Each found row
 * says which letters of its name matched.
 */
export function search<T extends Searchable>(items: readonly T[], query: string, options: SearchOptions<T> | ((item: T) => boolean) = {}): Found<T>[] {
	const { byName = () => false, uses, after } = typeof options === 'function' ? { byName: options } : options
	const words = query.toLowerCase().split(/\s+/).filter(Boolean)
	if (!words.length) return items.map((item) => ({ item }))
	const whole = words.join(' ')
	const scored: (Found<T> & { tier: number; loose: number; late: number; used: number; at: number })[] = []
	items.forEach((item, at) => {
		const name = item.label.toLowerCase()
		const others = [item.also ?? '', byName(item) ? '' : (item.group ?? '')].map((t) => t.toLowerCase()).filter(Boolean)
		let via: string | undefined
		let tier: number = TIER.word
		let loose = 0
		const spans: [number, number][] = []
		for (const w of words) {
			const short = w.length < INSIDE_FROM
			const inName = indexOfWord(name, w)
			const atStart = inName !== -1 && (inName === 0 || !wordChar.test(name[inName - 1]!))
			if (atStart || (inName !== -1 && !short)) {
				spans.push([inName, inName + w.length])
				if (!atStart) tier = Math.max(tier, TIER.inside)
				continue
			}
			if (others.some((t) => (short ? starts(t, w) : t.includes(w)))) {
				tier = Math.max(tier, TIER.other)
				continue
			}
			const alias = item.aliases?.find((a) => starts(a.toLowerCase(), w))
			if (alias) {
				via ??= alias
				tier = Math.max(tier, TIER.other)
				continue
			}
			// The name's initials are as good as a word start.
			const firsts = initialsMatch(name, w)
			const letters = firsts ?? (short ? null : fuzzyMatch(name, w))
			if (!letters) return
			if (!firsts) {
				tier = TIER.fuzzy
				// Fewer letters away from a word's start is the closer match.
				loose += 1 + letters.filter((p) => p > 0 && wordChar.test(name[p - 1]!)).length / 100
			}
			for (const p of letters) spans.push([p, p + 1])
		}
		const late = after?.(item) ? 1 : 0
		// A late row's aliases are its search words (a Settings page's), never as good as its name.
		if (name === whole) tier = TIER.exact
		else if (!late && item.aliases?.some((a) => a.toLowerCase() === whole)) tier = TIER.alias
		else if (name.startsWith(whole)) tier = TIER.start
		const marks = spans.length ? merge(spans) : undefined
		scored.push({ item, via: name === whole ? undefined : via, marks, tier, loose, late, used: uses?.(item) ?? 0, at })
	})
	return scored
		.sort((a, b) => a.tier - b.tier || a.late - b.late || a.loose - b.loose || b.used - a.used || a.at - b.at)
		.map(({ item, via, marks }) => ({ item, ...(via ? { via } : {}), ...(marks ? { marks } : {}) }))
}

/** `label` cut into runs, each marked or not, for drawing the matched letters bold. */
export function markRuns(label: string, marks: readonly [number, number][] | undefined): { text: string; hit: boolean }[] {
	if (!marks?.length) return [{ text: label, hit: false }]
	const out: { text: string; hit: boolean }[] = []
	let at = 0
	for (const [a, b] of marks) {
		const start = Math.min(Math.max(a, at), label.length)
		const end = Math.min(b, label.length)
		if (start > at) out.push({ text: label.slice(at, start), hit: false })
		if (end > start) out.push({ text: label.slice(start, end), hit: true })
		at = Math.max(at, end)
	}
	if (at < label.length) out.push({ text: label.slice(at), hit: false })
	return out
}

/** The ids run from the palette lately, the latest first, kept between visits. */
export function recentIds(storage: Pick<Storage, 'getItem'> | undefined, key: string): string[] {
	try {
		const got: unknown = JSON.parse(storage?.getItem(key) ?? '[]')
		return Array.isArray(got) ? got.filter((id): id is string => typeof id === 'string') : []
	} catch {
		return []
	}
}

/** Puts `id` at the front of the recent ids and saves the latest `keep` of them. */
export function noteRecent(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, key: string, id: string, keep = 12): string[] {
	const next = [id, ...recentIds(storage, key).filter((x) => x !== id)].slice(0, keep)
	try {
		storage?.setItem(key, JSON.stringify(next))
	} catch {
		// Storage is full or off: recents just don't carry over.
	}
	return next
}

/** How many times each id was run from the palette, kept beside the recent ids (under `<key>:uses`). */
export function useCounts(storage: Pick<Storage, 'getItem'> | undefined, key: string): Record<string, number> {
	try {
		const got: unknown = JSON.parse(storage?.getItem(`${key}:uses`) ?? '{}')
		if (!got || typeof got !== 'object' || Array.isArray(got)) return {}
		return Object.fromEntries(Object.entries(got).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0))
	} catch {
		return {}
	}
}

/** Counts one more run of `id` and saves the counts of the `keep` most used ids (`id` among them). */
export function noteUse(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined, key: string, id: string, keep = 50): Record<string, number> {
	const counts = useCounts(storage, key)
	counts[id] = (counts[id] ?? 0) + 1
	// The one just run wins a tie, so a new id is never the one dropped when the list is full.
	const next = Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1] || +(b[0] === id) - +(a[0] === id)).slice(0, keep))
	try {
		storage?.setItem(`${key}:uses`, JSON.stringify(next))
	} catch {
		// Storage is full or off: the counts just don't carry over.
	}
	return next
}

/** Ids by how often they were run, most first; a tie goes to the one run more lately (its place in `recent`). */
export function mostUsedIds(counts: Record<string, number>, recent: readonly string[] = []): string[] {
	const lately = (id: string) => {
		const i = recent.indexOf(id)
		return i < 0 ? Infinity : i
	}
	return Object.keys(counts).sort((a, b) => counts[b] - counts[a] || lately(a) - lately(b))
}
