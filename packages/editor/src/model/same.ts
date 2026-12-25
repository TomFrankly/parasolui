/** Whether two blocks say the same, their ids aside: a page read from Markdown has none. Pure: ProseMirror only. */
import { Mark, type Node } from 'prosemirror-model';

const sameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The attrs whose values differ, a block's `id` aside. */
export const changedAttrs = (a: Node, b: Node): string[] => Object.keys(a.attrs).filter((key) => key !== 'id' && !sameValue(a.attrs[key], b.attrs[key]));

/** Two nodes hold the same: every child says the same. */
export function sameContent(a: Node, b: Node): boolean {
	if (a.childCount !== b.childCount) return false;
	for (let i = 0; i < a.childCount; i++) if (!sameBlock(a.child(i), b.child(i))) return false;
	return true;
}

/** Two nodes say the same: type, marks, text, children and every attr but a block's `id`. */
export function sameBlock(a: Node, b: Node): boolean {
	if (a === b) return true;
	if (a.type !== b.type || a.childCount !== b.childCount || !Mark.sameSet(a.marks, b.marks)) return false;
	if (a.isText) return a.text === b.text;
	return !changedAttrs(a, b).length && sameContent(a, b);
}
