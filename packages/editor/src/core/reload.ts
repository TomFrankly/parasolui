/**
 * Taking an edit made elsewhere into the page on show (the file changed on disk, another window
 * saved): `reloadDoc`. Only what differs is changed, block by block and inside a block's text, so
 * the caret and selection stay with the text they were in, the blocks around them keep their ids
 * and their DOM (a picture isn't loaded again), the scroll doesn't move, a file on its way still
 * lands, and undo still takes back what was typed here. `loadDoc` (create.ts) is for another page.
 *
 * Blocks are compared without their ids: a document read from Markdown has none, and one that
 * differs only by ids is the same page, so nothing loads at all. What was typed here and isn't in
 * the other page is merged first (merge.ts).
 */
import { Fragment, Slice, type Node } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { ReplaceStep, Transform } from 'prosemirror-transform';
import { withIds } from '../model/ids';
import { pairBlocks } from '../model/pairs';
import { changedAttrs, sameBlock, sameContent } from '../model/same';
import { RELOAD } from './runtime';

export { changedAttrs, pairBlocks, sameBlock, sameContent };

/** Past this many changed blocks, the run they're in is replaced whole: a step for each would take longer than drawing them. */
const MOST_BLOCKS = 200;

function replace(tr: Transform, from: number, to: number, content: Fragment): void {
	if (from < to || content.size) tr.step(new ReplaceStep(from, to, new Slice(content, 0, 0)));
}

/** Steps on `tr` that turn the children of `a` (which start at `start`) into `b`'s, changing only what differs. */
function toward(tr: Transform, a: Node, b: Node, start: number): void {
	const pairs = pairBlocks(a, b);
	const same = (i: number) => sameBlock(a.child(i), b.child(pairs[i]));
	if (pairs.filter((j, i) => j < 0 || !same(i)).length > MOST_BLOCKS) pairs.forEach((j, i) => j >= 0 && !same(i) && (pairs[i] = -1));
	// From the end, so the places before a change stay as they were.
	let pos = start + a.content.size;
	let runEnd = pos;
	let j = b.childCount;
	for (let i = a.childCount - 1; i >= -1; i--) {
		if (i >= 0 && pairs[i] < 0) {
			pos -= a.child(i).nodeSize;
			continue;
		}
		const k = i < 0 ? -1 : pairs[i];
		replace(tr, pos, runEnd, Fragment.from(Array.from({ length: j - k - 1 }, (_, n) => b.child(k + 1 + n))));
		if (i < 0) break;
		runEnd = pos -= a.child(i).nodeSize;
		if (!same(i)) refine(tr, a.child(i), b.child(k), pos);
		j = k;
	}
}

/** One block turned into its other version: its text or its own blocks changed where they differ, else the whole block. */
function refine(tr: Transform, was: Node, next: Node, pos: number): void {
	const whole = (): void => replace(tr, pos, pos + was.nodeSize, Fragment.from(next));
	if (was.type !== next.type || was.isLeaf) return whole();
	const inside = new Transform(tr.doc);
	try {
		if (changedAttrs(was, next).length) inside.setNodeMarkup(pos, undefined, { ...next.attrs, ...('id' in was.attrs && { id: was.attrs.id }) });
		if (!was.isTextblock) toward(inside, was, next, pos + 1);
		else {
			const from = was.content.findDiffStart(next.content);
			const ends = was.content.findDiffEnd(next.content);
			if (from !== null && ends) {
				const over = Math.max(0, from - Math.min(ends.a, ends.b));
				replace(inside, pos + 1 + from, pos + 1 + ends.a + over, next.content.cut(from, ends.b + over));
			}
		}
	} catch {
		// Its blocks can't be changed one at a time (a node that needs all its children at once).
		return whole();
	}
	for (const step of inside.steps) tr.step(step);
}

/**
 * Shows `next` in place of the document on show without calling `onchange`, as an edit made
 * elsewhere to the same page. False when `next` says what's there already (nothing changes). The
 * undo history stays: it takes back what was done here, not what came in.
 */
export function reloadDoc(view: EditorView, next: Node): boolean {
	const { doc, tr } = view.state;
	toward(tr, doc, next, 0);
	for (const key of changedAttrs(doc, next)) tr.setDocAttribute(key, next.attrs[key]);
	if (!tr.docChanged) return false;
	view.dispatch(tr.setMeta(RELOAD, true).setMeta('addToHistory', false));
	return true;
}

/**
 * Both pages in one without the code that joins them (merge.ts, loaded later): `mine`, with each block of
 * `theirs` that is neither in it nor in a page both knew (`bases`) put after the one it follows. For a page
 * handed over as the editor goes away: a block changed on both sides is there twice, and nothing is lost.
 */
export function bothPages(mine: Node, theirs: Node, bases: readonly Node[]): Node {
	const blocks = [...mine.children];
	let at = 0;
	let added = 0;
	pairBlocks(theirs, mine).forEach((j, i) => {
		const y = theirs.child(i);
		if (j >= 0) at = Math.max(at, j + 1);
		if ((j >= 0 && sameBlock(y, mine.child(j))) || (y.isTextblock && !y.content.size) || bases.some((b) => b.children.some((x) => sameBlock(x, y)))) return;
		blocks.splice(at + added++, 0, y);
	});
	return withIds(mine.copy(Fragment.from(blocks)));
}
