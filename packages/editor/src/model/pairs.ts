/** Which blocks of two versions of a page are the same ones. Pure: ProseMirror only. */
import type { Node } from 'prosemirror-model';
import { sameBlock } from './same';

/** How much of the longer text two blocks share at their start and end, 0 to 1. */
function alike(a: Node, b: Node): number {
	const x = a.textContent;
	const y = b.textContent;
	const most = Math.min(x.length, y.length);
	let start = 0;
	while (start < most && x[start] === y[start]) start++;
	let end = 0;
	while (end < most - start && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
	return (start + end) / Math.max(1, x.length, y.length);
}

/**
 * For each block in `a`, the place in `b` of the same block, changed or not, or -1. Blocks are found
 * by saying the same, then by id; where the ids are no help (a page read from Markdown gets new
 * ones, or `byLikeness`), by how alike they are. Always in order: a block moved past another is one gone and one new.
 */
export function pairBlocks(a: Node, b: Node, byLikeness = false): number[] {
	const pairs = new Array<number>(a.childCount).fill(-1);
	const most = Math.min(a.childCount, b.childCount);
	let ids = false;
	const pair = (i: number, j: number) => {
		pairs[i] = j;
		ids ||= !!a.child(i).attrs.id && a.child(i).attrs.id === b.child(j).attrs.id;
	};
	let top = 0;
	for (; top < most && sameBlock(a.child(top), b.child(top)); top++) pair(top, top);
	let end = a.childCount;
	const shift = b.childCount - a.childCount;
	for (; end > top && end + shift > top && sameBlock(a.child(end - 1), b.child(end - 1 + shift)); end--) pair(end - 1, end - 1 + shift);

	// What's left of `b`, by id and by what it says.
	const found = new Map<string, number[]>();
	const put = (key: string, j: number) => found.set(key, [...(found.get(key) ?? []), j]);
	const says = (n: Node) => `${n.type.name} ${n.textContent}`;
	for (let j = top; j < end + shift; j++) {
		const node = b.child(j);
		if (node.attrs.id) put(`#${node.attrs.id}`, j);
		put(says(node), j);
	}
	const wants: [number, number][] = [];
	for (let i = top; i < end; i++) {
		const node = a.child(i);
		const byId = node.attrs.id ? found.get(`#${node.attrs.id}`)?.[0] : undefined;
		const j = byId ?? found.get(says(node))?.find((k) => k >= 0 && sameBlock(node, b.child(k)));
		if (j === undefined) continue;
		if (byId === undefined) found.set(says(node), found.get(says(node))!.filter((k) => k !== j));
		wants.push([i, j]);
	}
	for (const [i, j] of rising(wants)) pair(i, j);
	if (ids && !byLikeness) return pairs;

	let from = top - 1;
	let next = 0;
	for (let i = top; i < end; i++) {
		if (pairs[i] >= 0) {
			from = pairs[i];
			continue;
		}
		if (next <= i) for (next = i + 1; next < a.childCount && pairs[next] < 0; ) next++;
		const to = next < a.childCount ? pairs[next] : b.childCount;
		const left = next - i;
		let best = -1;
		let score = 0.4;
		for (let j = from + 1; j < Math.min(to, from + 20); j++) {
			const s = b.child(j).type === a.child(i).type ? alike(a.child(i), b.child(j)) : 0;
			if (s > score) (best = j), (score = s);
		}
		// As many here as there: each is the one in its place.
		if (best < 0 && left === to - from - 1 && b.child(from + 1).type === a.child(i).type) best = from + 1;
		if (best >= 0) from = pairs[i] = best;
	}
	return pairs;
}

/** The longest run of pairs whose second places only rise. */
function rising(pairs: [number, number][]): [number, number][] {
	const tails: number[] = [];
	const before: number[] = [];
	pairs.forEach(([, j], k) => {
		let lo = 0;
		let hi = tails.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (pairs[tails[mid]][1] < j) lo = mid + 1;
			else hi = mid;
		}
		before[k] = lo ? tails[lo - 1] : -1;
		tails[lo] = k;
	});
	const out: [number, number][] = [];
	for (let k = tails.at(-1) ?? -1; k >= 0; k = before[k]) out.unshift(pairs[k]);
	return out;
}
