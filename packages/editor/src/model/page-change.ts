/**
 * What changed in a page between two of its saves, as its top-level blocks: `PageEditor` gives it
 * with each hand-over, so an app that keeps pages by block sends and stores those and not the page.
 * Blocks that didn't change are the same nodes, so finding the ones that did is one comparison of
 * two pointers each. Pure: no DOM.
 */
import type { Node } from 'prosemirror-model';

/**
 * A page's change since the page the app has: its blocks from index `from` up to `to` (in its JSON's
 * `content`; `to` not included) become `blocks`, the new page's from `from` on. `from` and `to` alike
 * with no blocks: nothing changed.
 */
export type PageChange<T = unknown> = { from: number; to: number; blocks: T[] };

/**
 * The change from `had` to `now`, null for a page with nothing in it (saved as null). `blocks` is the
 * new page's saved blocks, one for each of `now`'s. Undefined when it isn't only blocks (the page's own attributes).
 */
export function pageChange<T>(had: Node | null, now: Node | null, blocks: readonly T[]): PageChange<T> | undefined {
	if (!now) return { from: 0, to: had?.childCount ?? 0, blocks: [] };
	if (!now.hasMarkup(now.type, had?.attrs ?? null)) return undefined;
	const a = had?.childCount ?? 0;
	const b = now.childCount;
	const most = Math.min(a, b);
	const same = (i: number, j: number) => had!.child(i) === now.child(j) || had!.child(i).eq(now.child(j));
	let from = 0;
	while (from < most && same(from, from)) from++;
	let end = 0;
	while (end < most - from && same(a - 1 - end, b - 1 - end)) end++;
	return { from, to: a - end, blocks: blocks.slice(from, b - end) };
}
