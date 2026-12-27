// Decorations kept by block, against a plain DecorationSet of the whole page built again after each
// random change: the same decorations in the same places, for the page and for each block.
import type { Node } from 'prosemirror-model';
import { EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { expect, it } from 'vitest';
import { nodesIn } from '../model/blocks';
import { readPage } from '../presets/page';
import { randomEdit, randomPage, Rng } from '../testing/arbitrary';
import { BlockDecorations, decorateAll, movedWith, rebuilt, redecorate, setIn, type BuildDecorations } from './decorations';

type Placed = { from: number; to: number; type: { attrs?: unknown; toDOM?: unknown }; spec: unknown };
const equal = (a: DecorationSet, b: DecorationSet) => (a as unknown as { eq(other: DecorationSet): boolean }).eq(b);
const plain = (set: DecorationSet) =>
	(set.find() as unknown as Placed[]).map((d) => `${d.from}-${d.to} ${JSON.stringify(d.type.attrs ?? null)} ${JSON.stringify(d.spec)}`).sort();

/** A block's color and depth on the block, each "a" in its text, and a widget where a list row's text starts. */
const build: BuildDecorations = (doc, span) => {
	const out: Decoration[] = [];
	nodesIn(doc, span.from, span.to, (node, pos) => {
		if (pos < span.from || node.isInline) return;
		if (node.attrs.color) out.push(Decoration.node(pos, pos + node.nodeSize, { class: `c-${node.attrs.color}` }));
		if (node.attrs.depth) out.push(Decoration.node(pos, pos + node.nodeSize, { class: 'deep' }, { depth: node.attrs.depth }));
		if (node.type.name === 'flat_list_item') out.push(Decoration.widget(pos + 1, () => document.createElement('i'), { side: -1, key: 'row' }));
		node.isTextblock && node.descendants((child, at) => void [...(child.text ?? '').matchAll(/a+/g)].forEach((m) => out.push(Decoration.inline(pos + 1 + at + m.index, pos + 1 + at + m.index + m[0].length, { class: 'a' }))));
	});
	return out;
};
const whole = (doc: Node) => DecorationSet.create(doc, build(doc, { first: 0, last: 0, from: 0, to: doc.content.size }));

const state = (rng: Rng, most: number) => EditorState.create({ doc: readPage(randomPage(rng, { most })).doc });

function expectSame(set: BlockDecorations, doc: Node, against: DecorationSet, what: string) {
	expect(set.doc, what).toBe(doc);
	expect(set.entries.length, what).toBe(doc.childCount);
	expect(plain(set), what).toEqual(plain(against));
	doc.forEach((block, offset) => {
		const inside = (s: DecorationSet) => plain((s as unknown as { forChild(offset: number, node: Node): DecorationSet }).forChild(offset, block));
		expect(inside(set), `${what}, in the block at ${offset}`).toEqual(inside(against));
	});
}

it('gives what a set of the whole page gives, after any change', () => {
	let kept = 0;
	for (let seed = 1; seed <= 60; seed++) {
		const rng = new Rng(seed);
		let now = state(rng, 14);
		let set = decorateAll(now.doc, build);
		let moved = set;
		let mapped = whole(now.doc);
		for (let step = 0; step < 20; step++) {
			const tr = randomEdit(rng, now);
			if (!tr) continue;
			const was = set;
			set = redecorate(set, tr, build);
			moved = movedWith(moved, tr, build);
			// Made again from where each one went: `map` leaves the ones in the middle of blocks put in a quote where no block starts.
			mapped = DecorationSet.create(tr.doc, mapped.map(tr.mapping, tr.doc).find());
			now = now.apply(tr);
			const what = `seed ${seed}, step ${step}`;
			expectSame(set, now.doc, whole(now.doc), what);
			expectSame(moved, now.doc, mapped, `${what}, moved`);
			expect(set.eq(was), what).toBe(equal(whole(now.doc), whole(tr.before)));
			expect(set.eq(whole(now.doc)), what).toBe(true);
			if (set.entries === was.entries) kept++;
			const at = rng.int(now.doc.content.size);
			expectSame(rebuilt(set, at, Math.min(at + 40, now.doc.content.size), build), now.doc, whole(now.doc), `${what}, built again at ${at}`);
			if (!now.doc.childCount) break;
		}
	}
	// A change that gives no block other decorations copies nothing.
	expect(kept).toBeGreaterThan(20);
});

it('takes one more decoration, on a block or inside one', () => {
	for (let seed = 1; seed <= 30; seed++) {
		const rng = new Rng(seed);
		const { doc } = state(rng, 8);
		const blocks: { node: Node; pos: number }[] = [];
		doc.descendants((node, pos) => (node.isInline ? false : void blocks.push({ node, pos })));
		const { node, pos } = rng.pick(blocks);
		const deco = Decoration.node(pos, pos + node.nodeSize, { class: 'hint' });
		expectSame(decorateAll(doc, build).with(deco), doc, whole(doc).add(doc, [deco]), `seed ${seed}`);
	}
});

it('makes the same set for a block of thousands as DecorationSet.create', () => {
	const row = (i: number) => ({ type: 'flat_list_item', attrs: { depth: i % 3, color: i % 7 ? null : 'red' }, content: [{ type: 'text', text: `a row ${i}` }] });
	const doc = readPage({ type: 'doc', content: [{ type: 'blockquote', content: Array.from({ length: 300 }, (_, i) => row(i)) }, row(1)] }).doc;
	const set = setIn(doc, build(doc, { first: 0, last: 1, from: 0, to: doc.content.size }));
	expect(plain(set)).toEqual(plain(whole(doc)));
	expect(equal(set, whole(doc))).toBe(true);
});
