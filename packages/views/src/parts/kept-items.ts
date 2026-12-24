/**
 * A list's items for its window (RowWindow), one a row. A row that stays keeps its item from last
 * time, so a row added to a long list, moved in it or taken out costs a copy of the list, not an
 * object for every row.
 *
 *   const kept = keptItems((it: Item) => it.id, (id, group) => ({ key: `${group}\u0000${id}`, id }))
 *   const items = $derived.by(() => {
 *     const itemsOf = kept()
 *     return groups.flatMap((g) => itemsOf(g.rows, g.key))
 *   })
 *
 * `make` works from the id and the group alone: an item isn't made again for anything else. A group
 * not asked for this time is let go.
 */
export function keptItems<T>(idOf: (item: T) => string, make: (id: string, group: string) => T): () => (ids: readonly string[], group?: string) => T[] {
	let last = new Map<string, T[]>()
	return () => {
		const before = last
		const now = (last = new Map<string, T[]>())
		return (ids, group = '') => {
			const items = carried(before.get(group) ?? [], ids, idOf, (id) => make(id, group))
			now.set(group, items)
			return items
		}
	}
}

function carried<T>(was: readonly T[], ids: readonly string[], idOf: (item: T) => string, make: (id: string) => T): T[] {
	const [n, m] = [ids.length, was.length]
	const out = new Array<T>(n)
	const most = Math.min(n, m)
	let a = 0
	for (; a < most && idOf(was[a]) === ids[a]; a++) out[a] = was[a]
	let b = 0
	for (; b < most - a && idOf(was[m - 1 - b]) === ids[n - 1 - b]; b++) out[n - 1 - b] = was[m - 1 - b]
	// Between the two ends: a row that moved leaves those it passed one place on, or one back.
	let i = a
	const end = m - b
	for (let j = a; j < n - b; j++) {
		const id = ids[j]
		if (i < end && idOf(was[i]) === id) out[j] = was[i++]
		else if (i + 1 < end && idOf(was[i + 1]) === id) (out[j] = was[i + 1]), (i += 2)
		else {
			out[j] = make(id)
			if (i < end && idOf(was[i]) !== ids[j + 1]) i++
		}
	}
	return out
}

/**
 * Where a grouped list's items are, by what each shows, for a list of each group's heading, its rows
 * unless it's folded, and its Load more line: no map of every row. `rows` says where a row is among
 * the rows of the groups that aren't folded, which each show in one group only (`onceRows`).
 */
export function groupedPlaces(groups: readonly { key: string; rows: readonly string[]; collapsed?: boolean; more?: number }[], rows: (id: string) => number) {
	const heads = new Map<string, number>()
	const mores = new Map<string, number>()
	// Of each open group: how many rows come before its own, and how many items that aren't rows.
	const starts: number[] = []
	const others: number[] = []
	let [n, other] = [0, 0]
	for (const g of groups) {
		heads.set(g.key, n + other++)
		if (g.collapsed) continue
		starts.push(n)
		others.push(other)
		n += g.rows.length
		if (g.more) mores.set(g.key, n + other++)
	}
	return {
		head: (group: string) => heads.get(group) ?? -1,
		more: (group: string) => mores.get(group) ?? -1,
		row: (id: string) => {
			const p = rows(id)
			if (p < 0) return -1
			let lo = 0
			let hi = starts.length
			while (lo < hi) {
				const mid = (lo + hi) >> 1
				if (starts[mid] <= p) lo = mid + 1
				else hi = mid
			}
			return p + others[lo - 1]
		},
	}
}
