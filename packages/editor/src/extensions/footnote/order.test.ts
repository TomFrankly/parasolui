// The footnotes' order and numbers, kept by block, against working them out from the whole page.
import { expect, it } from 'vitest';
import type { Node } from 'prosemirror-model';
import { footnotesLast } from '../../markdown/nodes/footnote';
import { pageSchemaWith } from '../../presets/page';
import { Rng } from '../../testing/arbitrary';
import { footnoteOrder, numbersOf } from './numbers';

const schema = pageSchemaWith({ footnotes: true });
const labels = ['1', '2', '3', '10', 'grid', 'Grid', '__proto__', 'constructor', 'é'];

it('are the same after any change', () => {
	const text = (rng: Rng) => Array.from({ length: 1 + rng.int(3) }, () => (rng.chance(0.4) ? schema.node('footnote_ref', { label: rng.pick(labels) }) : schema.text(rng.pick(['a', 'b ', 'é']))));
	const block = (rng: Rng): Node => {
		if (rng.chance(0.35)) return schema.node('footnote', { label: rng.pick(labels) }, text(rng));
		const p = schema.node('paragraph', null, rng.chance(0.1) ? [] : text(rng));
		return rng.chance(0.2) ? schema.node('blockquote', null, [p, schema.node('paragraph', null, text(rng))]) : p;
	};
	for (let seed = 1; seed <= 150; seed++) {
		const rng = new Rng(seed);
		let blocks = Array.from({ length: 1 + rng.int(12) }, () => block(rng));
		for (let step = 0; step < 8; step++) {
			const doc = schema.node('doc', null, blocks);
			const order: string[] = [];
			doc.descendants((n) => void (n.type.name === 'footnote_ref' && !order.includes(n.attrs.label) && order.push(n.attrs.label)));
			expect(footnoteOrder(doc)).toEqual(order);
			for (const label of labels) expect(numbersOf(doc).number(label)).toBe(order.indexOf(label) + 1);
			const isNote = (n: Node) => n.type.name === 'footnote';
			const rank = (n: Node) => (order.includes(n.attrs.label) ? order.indexOf(n.attrs.label) : order.length);
			const last = [...blocks.filter((n) => !isNote(n)), ...blocks.filter(isNote).sort((a, b) => rank(a) - rank(b))];
			const got = footnotesLast(doc);
			expect(got.childCount).toBe(last.length);
			expect(last.every((n, i) => n === got.child(i))).toBe(true);
			const at = rng.int(blocks.length);
			blocks = [...blocks.slice(0, at), ...(rng.chance(0.3) ? [] : [block(rng)]), ...blocks.slice(at + rng.int(2))];
			if (!blocks.length) blocks = [block(rng)];
		}
	}
});
