/**
 * A table as the page draws it: the schema's box and table, the box fading on each side that has
 * more to scroll to, so a table cut at the page's edge reads as one that scrolls.
 */
import { stripFade } from '@parasolui/ui/list';
import type { NodeView } from 'prosemirror-view';

export class TableBoxView implements NodeView {
	dom = document.createElement('div');
	contentDOM = document.createElement('tbody');
	private stop: (() => void) | undefined;

	constructor() {
		this.dom.className = 'pm-table';
		const table = document.createElement('table');
		table.append(this.contentDOM);
		this.dom.append(table);
		this.stop = typeof ResizeObserver === 'function' ? (stripFade()(this.dom) as () => void) : undefined;
	}

	/** The fade is the box's own style; anything else is ProseMirror's. */
	ignoreMutation(m: MutationRecord | { type: 'selection'; target: globalThis.Node }) {
		return m.type === 'attributes' && (m as MutationRecord).attributeName === 'style' && m.target === this.dom;
	}

	destroy() {
		this.stop?.();
	}
}
