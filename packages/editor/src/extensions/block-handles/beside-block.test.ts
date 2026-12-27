/**
 * A drag over a block's left or right edge (`besideBlock`): the block under the pointer is found among
 * the boxes already measured, and is the one a search through the drawn elements finds.
 */
import type { EditorView } from 'prosemirror-view';
import { afterEach, expect, it, vi } from 'vitest';
import { blocksOf, docContainer } from '../../model/blocks';
import { readPage } from '../../presets/page';
import { editorWith } from '../../testing';
import { randomPage, Rng } from '../../testing/arbitrary';
import { besideBlock } from './columns';
import { findDrop } from './target';

const real = Element.prototype.getBoundingClientRect;
afterEach(() => {
	Element.prototype.getBoundingClientRect = real;
});

/** A random page, its blocks laid out under each other (some with no box), 24 to 60 px tall with gaps between. */
function laidOut(rng: Rng, blocks: number): { view: EditorView; height: number } {
	const content: unknown[] = [];
	while (content.length < blocks) content.push(...(randomPage(rng).content ?? []));
	const view = editorWith({ node: readPage({ type: 'doc', content: content.slice(0, blocks) }).doc, tags: {} });
	const boxes = new Map<Element, DOMRect>();
	let y = 0;
	for (const b of blocksOf(docContainer(view.state.doc))) {
		const dom = view.nodeDOM(b.pos);
		if (!(dom instanceof HTMLElement) || rng.chance(0.1)) continue;
		const height = 24 + rng.int(36);
		boxes.set(dom, new DOMRect(100 + 24 * rng.int(3), y, 300 + rng.int(300), height));
		y += height + rng.int(12);
	}
	boxes.set(view.dom, new DOMRect(0, 0, 800, y));
	Element.prototype.getBoundingClientRect = function (this: Element) {
		return boxes.get(this) ?? new DOMRect();
	};
	return { view, height: y };
}

/** The block drawn at `y`, asking the view for each block's element. */
function blockAt(view: EditorView, y: number): number | null {
	for (const b of blocksOf(docContainer(view.state.doc))) {
		const r = (view.nodeDOM(b.pos) as HTMLElement).getBoundingClientRect();
		if (y >= r.top && y < r.bottom) return b.pos;
	}
	return null;
}

it('is beside the block drawn at the pointer’s height', () => {
	let found = 0;
	for (let seed = 1; seed <= 6; seed++) {
		const rng = new Rng(seed);
		const { view, height } = laidOut(rng, 12);
		const { doc } = view.state;
		const tops = blocksOf(docContainer(doc)).map((b) => b.pos);
		for (let i = 0; i < 30; i++) {
			const y = rng.int(height + 20) - 10;
			const set = [rng.pick(tops)];
			const spot = besideBlock(view, set, docContainer(doc), { x: rng.chance(0.5) ? 0 : 790, y, dx: 0, copy: true });
			const at = blockAt(view, y);
			if (spot) found++;
			if (spot) expect(spot.target.at, `seed ${seed}, y ${y}`).toBe(at);
			else if (at !== null && !set.includes(at)) expect(besideBlock(view, set, docContainer(doc), { x: 0, y, dx: 0, copy: true }), `seed ${seed}, y ${y}`).toBeNull();
		}
	}
	expect(found).toBeGreaterThan(30);
});

it('a move over a long page asks the view for no more elements than over a short one', () => {
	const asked = [10, 80].map((blocks) => {
		const { view, height } = laidOut(new Rng(3), blocks);
		const set = [0];
		const move = (y: number) => findDrop(view, set, { x: 300, y, dx: 0, copy: true });
		move(5);
		const nodeDOM = vi.spyOn(view, 'nodeDOM');
		for (let i = 1; i <= 10; i++) move((height * i) / 11);
		return nodeDOM.mock.calls.length;
	});
	expect(asked[1]).toBeLessThanOrEqual(asked[0] + 20);
});
