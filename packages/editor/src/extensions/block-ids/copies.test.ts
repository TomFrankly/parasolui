/**
 * Ids when a change leaves one on two blocks (a block split in two, a copy, a block moved): the
 * plugin looks only at the blocks the change touched, and gives what going over the whole page gives.
 */
import { Fragment, Node } from 'prosemirror-model';
import { EditorState, type Transaction } from 'prosemirror-state';
import { Mapping } from 'prosemirror-transform';
import { describe, expect, it, vi } from 'vitest';
import { blockIdAt, blockIdsPlugin, idBlocks } from '.';
import { readPage } from '../../presets/page';
import { randomEdit, randomPage, Rng } from '../../testing/arbitrary';

const maker = () => {
	let n = 0;
	return () => `new${String(++n).padStart(6, '0')}`;
};

/** The rules, block by block over the whole page. */
function plain(before: Node, tr: Transaction, makeId: () => string): (string | null)[] {
	const blocks = idBlocks(tr.doc);
	const back = new Mapping(tr.mapping.maps).invert();
	const used = new Set(blocks.map((b) => b.id));
	const fresh = () => {
		let id = makeId();
		while (used.has(id)) id = makeId();
		used.add(id);
		return id;
	};
	return blocks.map(({ id, pos }) => {
		if (!id) {
			const was = blockIdAt(before, back.map(pos, 1));
			if (!was || used.has(was)) return fresh();
			used.add(was);
			return was;
		}
		const same = blocks.filter((b) => b.id === id);
		const old = idBlocks(before).find((b) => b.id === id);
		const keeps = same.find((b) => old && b.pos === tr.mapping.map(old.pos, 1)) ?? same[0];
		return keeps.pos === pos ? id : fresh();
	});
}

function edit(rng: Rng, state: EditorState): Transaction | null {
	const { doc, tr } = state;
	const blocks = idBlocks(doc);
	const top: { node: Node; pos: number }[] = [];
	doc.forEach((node, pos) => void top.push({ node, pos }));
	const [a, b] = [rng.pick(blocks), rng.pick(blocks)];
	const [c, d] = [rng.pick(top), rng.pick(top)];
	switch (rng.int(7)) {
		case 0:
			return a.node.isTextblock ? tr.split(a.pos + 1 + rng.int(a.node.content.size + 1)) : null;
		case 1:
			return tr.insert(c.pos, d.node);
		case 2:
			return tr.insert(c.pos + c.node.nodeSize, [d.node, d.node, c.node]);
		case 3:
			return tr.insert(a.pos, b.node);
		case 4:
			tr.delete(c.pos, c.pos + c.node.nodeSize);
			return tr.insert(tr.mapping.map(d.pos), c.node);
		case 5: {
			// The same blocks and a copy, as one step over the page: its places say nothing.
			const nodes = top.map((t) => t.node);
			nodes.splice(rng.int(nodes.length + 1), rng.int(2), rng.pick(nodes));
			return tr.replaceWith(0, doc.content.size, Fragment.from(nodes));
		}
		default:
			return randomEdit(rng, state);
	}
}

describe('ids on two blocks', () => {
	it('come out as the whole page’s rules give them', () => {
		for (let seed = 1; seed <= 150; seed++) {
			const rng = new Rng(seed);
			const [mine, theirs] = [maker(), maker()];
			let state = EditorState.create({ doc: readPage(randomPage(rng, { most: 12 })).doc, plugins: [blockIdsPlugin(mine)] });
			for (let step = 0; step < 15; step++) {
				let tr: Transaction | null = null;
				try {
					tr = edit(rng, state);
				} catch {
					// A place that can't take it.
				}
				if (!tr?.docChanged) continue;
				const expected = plain(state.doc, tr, theirs);
				state = state.apply(tr);
				expect(idBlocks(state.doc).map((b) => b.id), `seed ${seed}, step ${step}`).toEqual(expected);
			}
		}
	});

	it('don’t send it over the page for a block split in two', () => {
		const doc = readPage({ type: 'doc', content: Array.from({ length: 300 }, (_, i) => ({ type: 'paragraph', content: [{ type: 'text', text: `row ${i}` }] })) }).doc;
		const state = EditorState.create({ doc, plugins: [blockIdsPlugin()] });
		const walk = vi.spyOn(Node.prototype, 'descendants');
		const next = state.apply(state.tr.split(4)).doc;
		const walks = walk.mock.calls.length;
		walk.mockRestore();
		expect(walks).toBe(0);
		expect(next.child(0).attrs.id).toBe(doc.child(0).attrs.id);
		expect(next.child(1).attrs.id).toMatch(/^[0-9a-z]{10}$/);
		expect(next.child(1).attrs.id).not.toBe(next.child(0).attrs.id);
	});
});
