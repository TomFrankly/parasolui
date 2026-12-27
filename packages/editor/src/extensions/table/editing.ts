/**
 * prosemirror-tables' editing plugin, looking for broken tables only where a change can have left
 * one. After each change its own check compares the page's blocks before and after, and where three
 * or more blocks went it loses its place and reads every block after them (for a hundred deleted from
 * a page of thousands, longer than the deletion itself). Here the same tables are found from both ends
 * of the page, and a table once seen whole isn't measured again; when one does need fixing, the
 * plugin's own check runs.
 */
import type { Node } from 'prosemirror-model';
import type { Plugin } from 'prosemirror-state';
import { TableMap, tableEditing } from 'prosemirror-tables';

/** Tables with nothing to fix. Nodes never change, so it stays so. */
const whole = new WeakSet<Node>();
const broken = (table: Node): boolean => {
	if (whole.has(table)) return false;
	if (TableMap.get(table).problems) return true;
	whole.add(table);
	return false;
};

/** Whether a table in this block, or the block itself, is broken. */
function anyBroken(node: Node): boolean {
	if (node.isTextblock || node.isLeaf) return false;
	if (node.type.spec.tableRole === 'table' && broken(node)) return true;
	for (let i = 0; i < node.childCount; i++) if (anyBroken(node.child(i))) return true;
	return false;
}

/** Whether prosemirror-tables, comparing these two, could find a table to fix. Never false when it would; may be true when it wouldn't. */
export function mayFixTables(old: Node, cur: Node): boolean {
	const most = Math.min(old.childCount, cur.childCount);
	let first = 0;
	while (first < most && old.child(first) === cur.child(first)) first++;
	let after = 0;
	while (after < most - first && old.child(old.childCount - 1 - after) === cur.child(cur.childCount - 1 - after)) after++;
	const oldEnd = old.childCount - after;
	const end = cur.childCount - after;
	// One block changed in place: what changed inside it.
	if (end - first === 1 && oldEnd - first === 1 && old.child(first).sameMarkup(cur.child(first))) {
		const now = cur.child(first);
		if (now.type.spec.tableRole === 'table' && broken(now)) return true;
		if (now.isTextblock || now.isLeaf) return false;
		return mayFixTables(old.child(first), now);
	}
	for (let i = first; i < end; i++) if (anyBroken(cur.child(i))) return true;
	// Its check looks up to two blocks ahead for the next one that stayed. Where more went, or a block put in is
	// one of those that stayed (a copy), it takes everything after for changed.
	let lost = oldEnd - end >= 3;
	for (let i = first; i < end && !lost; i++) for (let k = oldEnd; k < Math.min(old.childCount, i + 3); k++) lost ||= old.child(k) === cur.child(i);
	if (lost) for (let i = end; i < cur.childCount; i++) if (anyBroken(cur.child(i))) return true;
	return false;
}

export function tableEditingPlugin(): Plugin {
	const plugin = tableEditing();
	const check = plugin.spec.appendTransaction!;
	// Given the same state twice it sees no change, and only puts the selection right.
	plugin.spec.appendTransaction = function (trs, before, state) {
		return check.call(this, trs, before.doc === state.doc || mayFixTables(before.doc, state.doc) ? before : state, state);
	};
	return plugin;
}
