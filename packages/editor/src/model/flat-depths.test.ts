/** Depth changes worked out from the few rows they turn on, beside the same thing over every row. */
import { expect, it } from 'vitest';
import type { Node } from 'prosemirror-model';
import { EditorState, type Transaction } from 'prosemirror-state';
import { withGroups } from '../extensions/block-commands';
import { shiftSelected } from '../extensions/block-select/commands';
import { boxSelectPlugin, selectBlocksTr } from '../extensions/box-select';
import { changeDepthOf, rowsOf } from '../extensions/list';
import { schema } from '../presets/page';
import { Rng } from '../testing/arbitrary';
import { blockStarts, containers } from './blocks';
import { depthOf } from './depth';
import { rangeDepthChange, setDepthChange, survivorDepths, type FlatRow } from './flat';

const { doc, paragraph, heading, horizontal_rule, blockquote, flat_list_item } = schema.nodes;

/** A page of rows at any depths, kept to the rules or not, with quotes that hold some of their own. */
function rows(rng: Rng, count: number, inside = false): Node[] {
	return Array.from({ length: count }, () => {
		const depth = rng.int(5);
		if (rng.chance(0.1)) return horizontal_rule.create();
		if (rng.chance(0.1)) return heading.create({ level: 2, depth }, schema.text('Heading'));
		if (!inside && rng.chance(0.15)) return blockquote.create({ depth }, rows(rng, 1 + rng.int(6), true));
		return rng.chance(0.5) ? flat_list_item.create({ kind: rng.pick(['bullet', 'ordered', 'todo']), depth }, schema.text('Row')) : paragraph.create({ depth }, schema.text('Words'));
	});
}
const done = (run: (dispatch: (tr: Transaction) => void) => boolean) => {
	let doc: Node | null = null;
	run((tr) => (doc = tr.doc));
	return doc && JSON.stringify((doc as Node).toJSON());
};

it('Tab over any rows gives the depths that reading every row does', () => {
	let moved = 0;
	for (let seed = 1; seed <= 1200; seed++) {
		const rng = new Rng(seed);
		const page = doc.create(null, rows(rng, 2 + rng.int(14)));
		const state = EditorState.create({ doc: page, plugins: [boxSelectPlugin()] });
		const c = rng.pick(containers(page));
		const starts = blockStarts(c);
		const count = c.node.childCount;
		const action = rng.pick(['indent', 'outdent'] as const);
		const all = rowsOf(c.node);
		const put = (moves: { index: number; depth: number }[] | null) => {
			if (!moves) return null;
			const tr = state.tr;
			for (const m of moves) if ('depth' in c.node.child(m.index).attrs) tr.setNodeAttribute(starts[m.index], 'depth', m.depth);
			return JSON.stringify(tr.doc.toJSON());
		};

		const [first, last] = [rng.int(count), rng.int(count)].sort((a, b) => a - b);
		if (first < last) {
			const range = done((d) => changeDepthOf(state, d, action, { container: c.node, start: c.start, first, last }));
			expect(range, `seed ${seed}`).toBe(put(rangeDepthChange(all, first, last, action)));
			if (range) moved++;
		}
		const picked = Array.from({ length: count }, (_, i) => i).filter(() => rng.chance(0.4));
		if (!picked.length) continue;
		// Each with the deeper rows right after it.
		const groups = new Set<number>();
		for (const i of picked) for (let j = i; j === i || (j < count && depthOf(c.node.child(j)) > depthOf(c.node.child(i))); j++) groups.add(j);
		expect(withGroups(c.node, picked), `seed ${seed}`).toEqual([...groups].sort((a, b) => a - b));
		const boxed = state.apply(selectBlocksTr(state, picked.map((i) => starts[i])));
		const set = done((d) => shiftSelected(action)(boxed, d));
		expect(set, `seed ${seed}`).toBe(put(setDepthChange(all, [...groups], action)));
		if (set) moved++;
	}
	expect(moved).toBeGreaterThan(200);
});

it('a row left behind moves out a level for each of its parents that went', () => {
	/** The row's parent, looked for upward: the nearest shallower one, when that's by one level. A row at 0 has none. */
	const parent = (all: FlatRow[], i: number) => {
		let p = i - 1;
		while (p >= 0 && all[p].depth >= all[i].depth) p--;
		return all[i].depth > 0 && p >= 0 && all[p].depth === all[i].depth - 1 ? p : -1;
	};
	for (let seed = 1; seed <= 500; seed++) {
		const rng = new Rng(seed);
		const all = Array.from({ length: rng.int(30) }, () => ({ depth: rng.int(6) - (rng.chance(0.1) ? 1 : 0), fixed: false, list: true, removed: rng.chance(0.4) }));
		const expected = new Map<number, number>();
		all.forEach((row, i) => {
			let gone = 0;
			if (!row.removed && row.depth > 0) for (let p = parent(all, i); p >= 0; p = parent(all, p)) if (all[p].removed) gone++;
			if (gone) expected.set(i, Math.max(0, row.depth - gone));
		});
		expect(survivorDepths(all), `seed ${seed}`).toEqual(expected);
	}
});
