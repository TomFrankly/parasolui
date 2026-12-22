/**
 * What PageEditor needs when the page changed somewhere else while someone was typing here: the
 * merge, and the notice that offers what it couldn't put in the page. Loaded with the first change.
 */
import { Fragment, type Node } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import type { MergeConflict } from '../core/merge';
import { findBlockById } from '../model/ids';

export { mergeDocs, nearest } from '../core/merge';
export { default as ChangedElsewhere } from './ChangedElsewhere.svelte';
export type Conflict = MergeConflict;

/** What to say about a block in one line: its words, or what it is when it has none. */
export const wordsOf = (node: Node): string => node.textBetween(0, node.content.size, ' ', ' ').trim() || node.type.name.replace(/_/g, ' ');

/** Puts the other version of each block under this one (at the page's end when it's gone since), as one undo step. */
export function keepBoth(view: EditorView, conflicts: readonly Conflict[]): void {
	const { tr } = view.state;
	const { paragraph } = view.state.schema.nodes;
	for (const { mine, theirs } of conflicts) {
		// A copy: its blocks get ids of their own.
		const other = bare(theirs);
		// A block that only stands inside its own kind (a toggle's title, a cell) comes as what it holds.
		const standing = [Fragment.from(other), other.isTextblock ? Fragment.from(paragraph.create(null, other.content)) : other.content];
		const at = mine.attrs.id ? findBlockById(tr.doc, mine.attrs.id) : null;
		const $at = tr.doc.resolve(at ? at.pos : tr.doc.content.size);
		let placed = false;
		for (let depth = $at.depth; depth >= 0 && !placed; depth--) {
			const parent = $at.node(depth);
			const index = at ? $at.index(depth) + 1 : parent.childCount;
			const pos = at ? $at.posAtIndex(index, depth) : tr.doc.content.size;
			for (const content of standing)
				if (!placed && content.size && parent.canReplace(index, index, content)) {
					tr.insert(pos, content);
					placed = true;
				}
		}
		if (!placed) tr.insert(tr.doc.content.size, paragraph.create(null, view.state.schema.text(wordsOf(theirs))));
	}
	view.dispatch(tr);
}

function bare(node: Node): Node {
	if (node.isText || !('id' in node.attrs)) return node.isLeaf ? node : node.copy(Fragment.from(node.children.map(bare)));
	return node.type.create({ ...node.attrs, id: null }, Fragment.from(node.children.map(bare)), node.marks);
}
