/**
 * A relation is stored on one side only (bench v2): `a.af` holds the links (an artwork's `artists`),
 * and `b.bf` (a person's `artworks`) is worked out from them when both collections have loaded.
 * The data build (scripts/bench-v2.mjs) uses the same function to check it drops nothing.
 */
export type Relation = { a: string; af: string; amany?: boolean; b: string; bf: string; bmany?: boolean }

type Row = { id: string; values: Record<string, unknown> }

/** Each b row's worked-out links, by collection, row id and field. */
export type BackLinks = Map<string, Map<string, Record<string, string[]>>>

/**
 * The other side of each relation whose two collections are both loaded, and (when `touching` is
 * given) that involves one of those collections. Every row of b gets the field, empty when nothing
 * links to it; a relation whose a side isn't loaded gets nothing, so its field stays unset.
 * The links keep a's row order, as a build that stored both sides wrote them.
 */
export function backLinks(loaded: ReadonlyMap<string, readonly Row[]>, relations: readonly Relation[], kinds: Readonly<Record<string, string>>, touching?: ReadonlySet<string>): BackLinks {
	const out: BackLinks = new Map()
	for (const r of relations) {
		const from = loaded.get(r.a)
		const to = loaded.get(r.b)
		if (!from || !to || !kinds[r.a]) continue
		if (touching && !touching.has(r.a) && !touching.has(r.b)) continue
		let rows = out.get(r.b)
		if (!rows) out.set(r.b, (rows = new Map()))
		const lists = new Map<string, string[]>()
		for (const row of to) {
			let v = rows.get(row.id)
			if (!v) rows.set(row.id, (v = {}))
			lists.set(row.id, (v[r.bf] = []))
		}
		const kind = kinds[r.a]
		const prefix = `${kinds[r.b]}:`
		for (const row of from) {
			const x = row.values[r.af]
			if (x == null) continue
			for (const link of Array.isArray(x) ? x : [x]) {
				if (typeof link !== 'string' || !link.startsWith(prefix)) continue
				lists.get(link.slice(prefix.length))?.push(`${kind}:${row.id}`)
			}
		}
	}
	return out
}
