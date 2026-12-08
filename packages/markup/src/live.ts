/**
 * Keeps markup edits showing. Svelte owns the page, so a re-render, a reload or a tooltip that
 * opens again brings back the old words; the marks are the truth, and this puts them back. It
 * also remembers which node each mark sits on, for the numbered pins.
 */
import { getAttr, isCopyText, isOwnUi, quoteOf, readField, setAttr, SHELL_TIP, writeField } from './fields';
import { loadFont } from './fonts';
import { sourceOf } from './source';
import type { Mark } from './state.svelte';

const TIP_ATTRS = [SHELL_TIP, 'data-tip', 'title'];

type Live = {
	/** Where each mark sits now (its first node still on the page). */
	anchor(id: string): Element | null;
	/** Run again after marks change: applies new ones and puts removed ones back. */
	refresh(): void;
	/** A node a mark was just made on, so its pin shows before the next scan. */
	pin(id: string, node: Node): void;
	stop(): void;
};

const elOf = (node: Node) => (node instanceof Element ? node : node.parentElement);

/** The first family a `font-family` value names, to load it from Google Fonts. */
export const familyOf = (value: string) => value.match(/^\s*['"]?([^'",]+)/)?.[1].trim() ?? '';

/** Puts a style mark's values on `el`, over its classes; drops the ones it no longer sets. */
function applyStyle(el: Element, styles: Record<string, { to: string }>, had: string[]) {
	if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
	for (const prop of had) if (!(prop in styles)) el.style.removeProperty(prop);
	for (const [prop, { to }] of Object.entries(styles)) {
		if (el.style.getPropertyValue(prop) !== to) el.style.setProperty(prop, to, 'important');
		if (prop === 'font-family' && familyOf(to)) void loadFont(familyOf(to), [100, 200, 300, 400, 500, 600, 700, 800, 900]);
	}
}

export function keepEdits(getMarks: () => Mark[]): Live {
	/** Nodes each mark changed, so a removed mark can be put back. */
	const applied = new Map<string, { mark: Mark; nodes: Set<Text | Element> }>();
	/** The properties each style mark last put on the page, so one it drops comes off. */
	const styled = new Map<string, string[]>();
	const anchors = new Map<string, Node>();

	function note(mark: Mark, node: Text | Element) {
		let entry = applied.get(mark.id);
		if (!entry) applied.set(mark.id, (entry = { mark, nodes: new Set() }));
		entry.nodes.add(node);
		anchors.set(mark.id, node);
	}

	function attrsFor(m: Mark): string[] {
		return m.attr && TIP_ATTRS.includes(m.attr) ? TIP_ATTRS : m.attr ? [m.attr] : [];
	}

	/** Puts every edit's new words on the matching nodes in `root`. */
	function scan(root: Node, marks: Mark[]) {
		const edits = marks.filter((m) => m.kind === 'edit' && m.from != null && m.to != null);
		const notes = marks.filter((m) => m.kind === 'note' && !anchors.get(m.id)?.isConnected);
		// A style mark with a source shows on every part that tag makes, as a change to it would.
		const styles = marks.filter((m) => m.kind === 'style' && m.at && m.styles);
		if (!edits.length && !notes.length && !styles.length) return;
		const textEdits = edits.filter((m) => !m.attr);
		const attrEdits = edits.filter((m) => m.attr && m.from);
		const added = edits.filter((m) => m.attr && !m.from);
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
		for (let node: Node | null = root; node; node = walker.nextNode()) {
			if (node instanceof Text) {
				if (!textEdits.length || !isCopyText(node)) continue;
				const value = node.data.trim();
				for (const m of textEdits) {
					if (value !== m.from && value !== m.to) continue;
					if (sourceOf(node)?.at !== m.at) continue;
					if (value === m.from) writeField({ node }, m.to!);
					note(m, node);
				}
			} else if (node instanceof Element) {
				if (isOwnUi(node)) continue;
				for (const m of attrEdits) {
					for (const attr of attrsFor(m)) {
						const value = getAttr(node, attr);
						if (value !== m.from && value !== m.to) continue;
						if (sourceOf(node)?.at !== m.at) continue;
						if (value === m.from) writeField({ node, attr }, m.to!);
						note(m, node);
					}
				}
				// A new tooltip: the element at its source that still says what it said.
				for (const m of added) {
					const value = getAttr(node, m.attr!);
					if (value && value !== m.to) continue;
					if (sourceOf(node)?.at !== m.at || !quoteOf(node).startsWith(m.quote ?? '')) continue;
					if (!value) setAttr(node, m.attr!, m.to!);
					note(m, node);
				}
				for (const m of styles) {
					if (sourceOf(node)?.at !== m.at) continue;
					applyStyle(node, m.styles!, styled.get(m.id) ?? []);
					note(m, node);
				}
				for (const m of notes) {
					if (!m.quote || sourceOf(node)?.at !== m.at) continue;
					if ((node.textContent ?? '').replace(/\s+/g, ' ').trim().startsWith(m.quote)) anchors.set(m.id, node);
				}
			}
		}
	}

	/** Puts the old words back on every node of the marks not in `keep`. */
	function revert(keep: Set<string>) {
		for (const [id, { mark, nodes }] of applied) {
			if (keep.has(id)) continue;
			for (const node of nodes) {
				if (mark.kind === 'style') {
					for (const prop of styled.get(id) ?? []) if (node instanceof HTMLElement || node instanceof SVGElement) node.style.removeProperty(prop);
					continue;
				}
				if (!mark.from && mark.attr) {
					if (node instanceof Element && getAttr(node, mark.attr) === mark.to) setAttr(node, mark.attr, null);
					continue;
				}
				for (const attr of attrsFor(mark).length ? attrsFor(mark) : [undefined]) {
					if (node.isConnected && readField({ node, attr }) === mark.to) writeField({ node, attr }, mark.from!);
				}
			}
			applied.delete(id);
			anchors.delete(id);
			styled.delete(id);
		}
	}

	/** A style mark whose part has no source sits only on the part it was made on. */
	function applyPinned(marks: Mark[]) {
		for (const m of marks) {
			if (m.kind !== 'style' || !m.styles) continue;
			const el = anchors.get(m.id);
			if (!m.at && el instanceof Element && el.isConnected) (applyStyle(el, m.styles, styled.get(m.id) ?? []), note(m, el));
			// Every part it's on drops what it no longer sets.
			const had = styled.get(m.id) ?? [];
			for (const node of applied.get(m.id)?.nodes ?? []) if (node instanceof Element && node.isConnected) applyStyle(node, m.styles, had);
			styled.set(m.id, Object.keys(m.styles));
		}
	}

	function refresh() {
		const marks = getMarks();
		const ids = new Set(marks.map((m) => m.id));
		revert(ids);
		for (const id of anchors.keys()) if (!ids.has(id)) anchors.delete(id);
		scan(document.body, marks);
		applyPinned(marks);
	}

	let queued = new Set<Node>();
	const observer = new MutationObserver((records) => {
		for (const r of records) {
			if (isOwnUi(r.target)) continue;
			if (r.type === 'childList') r.addedNodes.forEach((n) => queued.add(n));
			else queued.add(r.target);
		}
		if (queued.size === 0) return;
		const roots = queued;
		queued = new Set();
		const marks = getMarks();
		for (const node of roots) if (node.isConnected) scan(node, marks);
	});
	observer.observe(document.body, {
		subtree: true,
		childList: true,
		characterData: true,
		attributes: true,
		attributeFilter: ['data-tip', 'title', 'aria-label', 'placeholder', 'alt']
	});
	refresh();

	return {
		anchor(id) {
			const node = anchors.get(id);
			return node?.isConnected ? elOf(node) : null;
		},
		refresh,
		pin(id, node) {
			anchors.set(id, node);
		},
		/** Markup mode is off: the page goes back to its own words. */
		stop() {
			observer.disconnect();
			revert(new Set());
		}
	};
}
