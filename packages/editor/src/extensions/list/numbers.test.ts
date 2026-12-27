// The numbers kept from one change to the next (plugin.ts), against counting the whole page again.
import { EditorState } from 'prosemirror-state';
import type { DecorationSet } from 'prosemirror-view';
import { expect, it } from 'vitest';
import type { BlockDecorations } from '../../core/decorations';
import { bullet, callout, doc, numbered, p, quote, todo } from '../../testing';
import { schema } from '../../index';
import { randomEdit, Rng } from '../../testing/arbitrary';
import { buildFlatListPlugin } from './plugin';
import { allListOrdinals } from './rows';

const plugin = buildFlatListPlugin({ markersOnly: true });
const setOf = (state: EditorState) => plugin.getState(state) as BlockDecorations;
const shown = (state: EditorState) =>
	((setOf(state) as DecorationSet).find() as unknown as { from: number; to: number; type: { attrs: Record<string, string> } }[])
		.map((d) => ({ pos: d.from, size: d.to - d.from, ordinal: d.type.attrs['data-ordinal'], digits: Number(d.type.attrs['data-digits']) }))
		.sort((a, b) => a.pos - b.pos);

it('are what counting the whole page gives, after any change to rows, their kind, depth and start', () => {
	for (let seed = 1; seed <= 120; seed++) {
		const rng = new Rng(seed);
		const some = (n: number) => Array.from({ length: n }, () => numbered(rng.int(3), rng.pick(['a', 'b c', ''])));
		let state = EditorState.create({ doc: doc(...some(6), p('x'), ...some(3), quote(...some(3)), callout(...some(2), bullet('c')), ...some(5), todo(1, 'd'), ...some(4)).node, plugins: [plugin] });
		for (let step = 0; step < 25; step++) {
			let tr = randomEdit(rng, state);
			if (rng.chance(0.4)) {
				const at: number[] = [];
				state.doc.descendants((node, pos) => void (node.type.name === 'flat_list_item' && at.push(pos)));
				if (!at.length) break;
				const [name, value] = rng.pick([['kind', 'ordered'], ['kind', 'bullet'], ['depth', rng.int(3)], ['start', rng.pick([null, 3, 40])], ['checked', true]] as const);
				tr = state.tr.setNodeAttribute(rng.pick(at), name, value);
				// Two rows changed at once, the page as long as it was.
				if (rng.chance(0.3)) tr.setNodeAttribute(rng.pick(at), 'kind', 'todo').insertText('y', at[0] + 1);
			}
			if (!tr) continue;
			state = state.apply(tr);
			expect(shown(state), `seed ${seed}, step ${step}`).toEqual(allListOrdinals(state.doc));
		}
	}
});

it('aren’t counted again for a letter typed in a list, however long it is', () => {
	const rows = Array.from({ length: 300 }, () => schema.nodes.flat_list_item.create({ kind: 'ordered' }, schema.text('a')));
	const state = EditorState.create({ doc: schema.node('doc', null, rows), plugins: [plugin] });
	const typed = state.apply(state.tr.insertText('z', 1 + 3 * 150));
	expect(setOf(typed).entries).toBe(setOf(state).entries);
	const split = state.apply(state.tr.split(2 + 3 * 150));
	expect(shown(split).at(-1)!.ordinal).toBe('301');
});
