/**
 * The mention chip: an icon, then the name; a fill on hover and when selected. Drawn
 * from the editor's mention source, and looked over again every half minute (dates move on, and a
 * source may have new names it told nobody about) and when the global source changes.
 *
 * In ui/ since it mounts a Svelte icon.
 */
import type { Node } from 'prosemirror-model';
import type { NodeView } from 'prosemirror-view';
import { mount, unmount } from 'svelte';
import { ParasolIcon } from '@parasolui/ui/icon';
import { Icon } from '@parasolui/ui/icon-picker';
import type { MentionSource } from '../core/services';
import { mentionInfo, onMentionSource } from '../extensions/mention';

const views = new Set<MentionView>();
const ICON_NAME = /^[a-z0-9]+(-[a-z0-9]+)*:[a-z0-9]+(-[a-z0-9]+)*$/;
let ticker: ReturnType<typeof setInterval> | undefined;

export class MentionView implements NodeView {
	dom: HTMLElement;
	private iconBox = document.createElement('span');
	private text = document.createElement('span');
	private icon = '';
	private drawn: ReturnType<typeof mount> | null = null;
	constructor(
		private node: Node,
		private source?: MentionSource,
	) {
		this.dom = document.createElement('span');
		this.dom.className = 'pm-mention';
		this.dom.contentEditable = 'false';
		// A name, not words to check: "Deleted page" or a person's name gets no red underline.
		this.dom.spellcheck = false;
		this.iconBox.className = 'pm-mention-icon';
		// The name says what it is; the icon is decoration.
		this.iconBox.setAttribute('aria-hidden', 'true');
		this.text.className = 'pm-mention-text';
		this.dom.append(this.iconBox, this.text);
		this.render();
		views.add(this);
		ticker ??= setInterval(refreshMentions, 30_000);
	}
	/** Writes only what isn't there yet: nearly every half minute, nothing has changed. */
	render() {
		const id = String(this.node.attrs.id);
		const info = mentionInfo(id, String(this.node.attrs.label), this.source);
		if (this.dom.getAttribute('data-mention') !== id) this.dom.setAttribute('data-mention', id);
		this.dom.toggleAttribute('data-gone', !!info.gone);
		this.dom.toggleAttribute('data-date', id.startsWith('date:'));
		if (this.text.textContent !== info.label) this.text.textContent = info.label;
		if (!info.tip) this.dom.removeAttribute('data-tip');
		else if (this.dom.getAttribute('data-tip') !== info.tip) this.dom.setAttribute('data-tip', info.tip);
		const icon = info.icon ?? 'lucide:at-sign';
		const key = typeof icon === 'string' ? icon : JSON.stringify(icon);
		if (key !== this.icon) {
			if (this.drawn) void unmount(this.drawn);
			// A set's icon by name is ParasolIcon, as it always was; a thing's own icon (an emoji, a
			// picture, a coloured icon) is the kit's Icon, as the sidebar and a page draw it.
			this.drawn = typeof icon === 'string' && ICON_NAME.test(icon) ? mount(ParasolIcon, { target: this.iconBox, props: { name: icon } }) : mount(Icon, { target: this.iconBox, props: { value: icon } });
			this.icon = key;
		}
	}
	update(node: Node) {
		if (node.type !== this.node.type) return false;
		this.node = node;
		this.render();
		return true;
	}
	ignoreMutation = () => true;
	stopEvent = () => false;
	destroy() {
		if (this.drawn) void unmount(this.drawn);
		views.delete(this);
		if (!views.size) ticker = (clearInterval(ticker), undefined);
	}
}

/** A chip drawn from the global mention source (the old mentions.ts export). */
export const mentionNodeView = (node: Node) => new MentionView(node);

/** Draws every chip again: names changed, or the time moved on. */
export function refreshMentions() {
	views.forEach((v) => v.render());
}
onMentionSource(refreshMentions);
