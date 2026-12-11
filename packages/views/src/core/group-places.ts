/**
 * A row's place in a grouped view at once, as rows come in parts: what grouping noted about where
 * each row went (makeGroups in query.ts), looked up by the source's own index of ids. Inside the
 * package only: core/index.ts doesn't export it.
 */
import { positionsOf } from './columns'

/** Where each row of `ids` went when a view's rows were grouped: the group's rows, and its place in them. */
export type Where = { ids: readonly string[]; rows: (readonly string[] | undefined)[]; at: Int32Array }
/** Each group's rows, to what was noted as they were grouped. */
export const whereIn = new WeakMap<readonly string[], Where>()
/** A grouped view's rows (each in one group): what was noted, and where each group's rows start in them. */
export const groupedFrom = new WeakMap<readonly string[], { where: Where; starts: Map<readonly string[], number> }>()

/**
 * Where `id` is in a group's `rows` (-1 if it isn't), as `rows.indexOf` would say but at once: from
 * what grouping the view's rows noted, found by the source's own index of ids (which carries over
 * as rows come in parts), else from an index of `rows` made once.
 */
export function placeInGroup(rows: readonly string[], id: string): number {
	const w = whereIn.get(rows)
	if (!w) return positionsOf(rows).get(id) ?? -1
	const i = positionsOf(w.ids).get(id)
	return i !== undefined && w.rows[i] === rows ? w.at[i] : -1
}
