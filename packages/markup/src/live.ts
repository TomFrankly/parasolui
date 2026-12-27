/**
 * Keeps markup edits showing. Svelte owns the page, so a re-render, a reload or a tooltip that
 * opens again brings back the old words; the marks are the truth, and this puts them back. It
 * also remembers which node each mark sits on, for the numbered pins.
 */
import { getAttr, isCopyText, isOwnUi, OWN_UI, quoteOf, readField, setAttr, SHELL_TIP, writeField } from './fields';
import { loadFont } from './fonts';
import { ownAt, sourceOf } from './source';
import { startOfText } from './words';
import { COPY_ATTR, type Mark } from './state.svelte';

const TIP_ATTRS = [SHELL_TIP, 'data-tip', 'title'];
/** What makes a part Markup's own (OWN_UI). */
const OWN_ATTRS = ['data-markup-ui', 'data-markup-popover'];

type Live = {
	/** Where each mark sits now (its first node still on the page). */
	anchor(id: string): Element | null;
	/** Run again after marks change: applies new ones and puts removed ones back. `typing`: an edit is being typed, so it's run for every letter. */
	refresh(typing?: boolean): void;
	/** A node a mark was just made on, so its pin shows before the next scan. */
	pin(id: string, node: Node): void;
	/** Puts a duplicate mark's copy in the page, right after `after` (before it, for a mark `before`), and returns it. */
	copy(mark: Mark, after: Element): Element;
	/** The copy a duplicate mark put in the page, while it's there. */
	copyOf(id: string): Element | null;
	stop(): void;
};

const elOf = (node: Node) => (node instanceof Element ? node : node.parentElement);

/** The first family a `font-family` value names, to load it from Google Fonts. */
export const familyOf = (value: string) => value.match(/^\s*['"]?([^'",]+)/)?.[1].trim() ?? '';

/** What a style mark puts on each of its parts: its values, and the properties it had set and no longer does. */
type Look = { values: [prop: string, to: string][]; dropped: string[] };

/** Puts a style mark's values on `el`, over its classes; drops the ones it no longer sets. */
function applyStyle(el: Element, { values, dropped }: Look) {
	if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
	const { style } = el;
	for (const prop of dropped) style.removeProperty(prop);
	for (const [prop, to] of values) {
		if (style.getPropertyValue(prop) !== to) style.setProperty(prop, to, 'important');
		if (prop === 'font-family' && familyOf(to)) void loadFont(familyOf(to), [100, 200, 300, 400, 500, 600, 700, 800, 900]);
	}
}

/** Whether a node is in a copy Duplicate made: the app's own marks leave it alone. */
export const inCopy = (node: Node) => !!elOf(node)?.closest(`[${COPY_ATTR}]`);

/** A part of the page that says where it is in the source: `copied`, in a copy Duplicate made. */
type Placed = { node: Text | Element; at: string; copied: boolean };

/** Every part at or under `root` whose source is one of `wanted`, in page order: never Markup's own, nor words that aren't for reading. */
function placedIn(root: Node, wanted: ReadonlySet<string> | ReadonlyMap<string, unknown>): Placed[] {
	const out: Placed[] = [];
	if (isOwnUi(root)) return out;
	const visit = (node: Node, above: string | undefined, copied: boolean, words: boolean) => {
		if (node instanceof Text) {
			if (words && above !== undefined && wanted.has(above)) out.push({ node, at: above, copied });
			return;
		}
		if (!(node instanceof Element) || (node !== root && node.matches(OWN_UI))) return;
		const at = ownAt(node) ?? above;
		copied ||= node.hasAttribute(COPY_ATTR);
		if (at !== undefined && wanted.has(at)) out.push({ node, at, copied });
		words &&= !NOT_WORDS.has(node.localName);
		for (let child = node.firstChild; child; child = child.nextSibling) visit(child, at, copied, words);
	};
	const parent = root.parentElement;
	visit(root, sourceOf(parent)?.at, inCopy(root), !parent?.closest([...NOT_WORDS].join()));
	return out;
}
const NOT_WORDS = new Set(['script', 'style', 'noscript', 'template']);

/** The marks about one source line, by what they look for there (each in the marks' order). */
type Looking = {
	/** Text edits, by the words they'd find: the old ones or the new. */
	text: Map<string, Mark[]>;
	/** Edits of an attribute, the attributes they read, and every value one of them would find. */
	attrs: Mark[];
	names: Set<string>;
	values: Set<string>;
	/** New tooltips. */
	added: Mark[];
	styles: { mark: Mark; look: Look }[];
	/** Notes with no part yet, and the length of their longest quote. */
	notes: Mark[];
	quote: number;
	/** Duplicates whose copy isn't in the page, and the parts each could be a copy of. */
	dups: Mark[];
	originals: Element[];
};

type WithMeta = Element & { __svelte_meta?: unknown };

/**
 * A copy of `el` for a duplicate mark: its tags carry the source the original's do (so Inspect
 * names it), no `id` is repeated, and it says `text`.
 */
export function copyElement(el: Element, id: string, text: string): Element {
	const copy = el.cloneNode(true) as Element;
	const from = [el, ...el.querySelectorAll('*')];
	const to = [copy, ...copy.querySelectorAll('*')];
	from.forEach((orig, i) => {
		const meta = (orig as WithMeta).__svelte_meta;
		if (meta && to[i]) (to[i] as WithMeta).__svelte_meta = meta;
		to[i]?.removeAttribute('id');
	});
	copy.setAttribute(COPY_ATTR, id);
	setCopyText(copy, text);
	return copy;
}

/** On a copy with no words yet (a new part from the insert line), so it keeps a line's height. */
export const BLANK_ATTR = 'data-markup-blank';

/** The text node a copy's words go in, once it's been emptied (an empty node has no words to find it by). */
const wordsNode = new WeakMap<Element, Text>();

/** The words in a copy: the only words it carries take them, else they replace all it says. */
export function setCopyText(copy: Element, text: string) {
	const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
	const words: Text[] = [];
	for (let t = walker.nextNode(); t; t = walker.nextNode()) if ((t as Text).data.trim()) words.push(t as Text);
	if (!words.length && wordsNode.get(copy)?.isConnected) words.push(wordsNode.get(copy)!);
	if (words.length === 1) {
		writeField({ node: words[0] }, text);
		wordsNode.set(copy, words[0]);
	} else {
		copy.textContent = text;
		wordsNode.set(copy, copy.firstChild instanceof Text ? copy.firstChild : copy.appendChild(document.createTextNode('')));
	}
	markBlank(copy);
}

/** The text node that holds a copy's words, empty or not. */
export function copyWordsNode(copy: Element): Text | null {
	const known = wordsNode.get(copy);
	if (known && copy.contains(known)) return known;
	const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
	for (let t = walker.nextNode(); t; t = walker.nextNode()) if (isCopyText(t)) return t as Text;
	return null;
}

/** Marks a copy blank while it has no words, so it keeps a line's height to type into. */
export function markBlank(copy: Element) {
	copy.toggleAttribute(BLANK_ATTR, !copyText(copy));
}

/** The words a copy carries, as one line. */
export const copyText = (copy: Element) => (copy.textContent ?? '').replace(/\s+/g, ' ').trim();

export function keepEdits(getMarks: () => Mark[]): Live {
	/** Nodes each mark changed, so a removed mark can be put back. */
	const applied = new Map<string, { mark: Mark; nodes: Set<Text | Element> }>();
	/** The properties each style mark last put on the page, so one it drops comes off. */
	const styled = new Map<string, string[]>();
	const anchors = new Map<string, Node>();

	function lookOf(m: Mark): Look {
		const styles = m.styles!;
		return { values: Object.entries(styles).map(([prop, { to }]) => [prop, to]), dropped: (styled.get(m.id) ?? []).filter((prop) => !(prop in styles)) };
	}
	/** The copy each duplicate mark put in the page. */
	const copies = new Map<string, Element>();

	function placeCopy(m: Mark, after: Element): Element {
		const copy = copyElement(after, m.id, m.to ?? m.from ?? '');
		if (m.before) after.before(copy);
		else after.after(copy);
		copies.set(m.id, copy);
		anchors.set(m.id, copy);
		return copy;
	}

	function note(mark: Mark, node: Text | Element) {
		let entry = applied.get(mark.id);
		if (!entry) applied.set(mark.id, (entry = { mark, nodes: new Set() }));
		entry.nodes.add(node);
		anchors.set(mark.id, node);
	}

	function attrsFor(m: Mark): string[] {
		return m.attr && TIP_ATTRS.includes(m.attr) ? TIP_ATTRS : m.attr ? [m.attr] : [];
	}

	/** What each mark looks for, by its source line. A part with no source is never a mark's. */
	function lookingFor(marks: Mark[]) {
		const by = new Map<string, Looking>();
		const at = (m: Mark) => {
			let l = by.get(m.at!);
			if (!l) by.set(m.at!, (l = { text: new Map(), attrs: [], names: new Set(), values: new Set(), added: [], styles: [], notes: [], quote: 0, dups: [], originals: [] }));
			return l;
		};
		const dups: Mark[] = [];
		for (const m of marks) {
			// A duplicate whose copy isn't in the page (a reload, a re-render) goes back after its element.
			if (m.kind === 'duplicate' && !copies.get(m.id)?.isConnected) {
				dups.push(m);
				if (!m.after && m.at) at(m).dups.push(m);
			}
			if (!m.at) continue;
			// A style mark with a source shows on every part that tag makes, as a change to it would.
			if (m.kind === 'style' && m.styles) at(m).styles.push({ mark: m, look: lookOf(m) });
			else if (m.kind === 'note' && m.quote && !anchors.get(m.id)?.isConnected) {
				const l = at(m);
				l.notes.push(m);
				l.quote = Math.max(l.quote, m.quote.length);
			} else if (m.kind === 'edit' && m.from != null && m.to != null) {
				const l = at(m);
				if (m.attr) (m.from ? l.attrs : l.added).push(m);
				for (const name of attrsFor(m)) l.names.add(name);
				for (const words of new Set([m.from, m.to])) {
					if (m.attr) l.values.add(words);
					else if (l.text.has(words)) l.text.get(words)!.push(m);
					else l.text.set(words, [m]);
				}
			}
		}
		return { by, dups };
	}
	type Search = ReturnType<typeof lookingFor>;
	/** Whether what this search finds in one part changes what it looks for in the next: a note gets its one part, a duplicate its copy. */
	const settles = ({ by, dups }: Search) => dups.length > 0 || [...by.values()].some((l) => l.notes.length > 0);

	/** Puts every edit's new words on the matching nodes in `root`. */
	function scan(root: Node, { by, dups }: Search, dressed?: Map<Node, string>) {
		if (!by.size && !dups.length) return;
		for (const { node, at, copied } of root === document.body ? placedOnPage(by) : placedIn(root, by)) {
			const looking = by.get(at);
			if (!looking) continue;
			if (node instanceof Text) {
				const value = node.data.trim();
				if (!value || copied) continue;
				for (const m of looking.text.get(value) ?? []) {
					if (value === m.from) writeField({ node }, m.to!);
					note(m, node);
				}
				continue;
			}
			for (const { mark, look } of looking.styles) {
				applyStyle(node, look);
				note(mark, node);
				dressed?.set(node, at);
			}
			if (copied) continue;
			if (looking.dups.length) looking.originals.push(node);
			if (looking.attrs.length && [...looking.names].some((name) => looking.values.has(getAttr(node, name) ?? ''))) {
				for (const m of looking.attrs) {
					for (const attr of attrsFor(m)) {
						const value = getAttr(node, attr);
						if (value !== m.from && value !== m.to) continue;
						if (value === m.from) writeField({ node, attr }, m.to!);
						note(m, node);
					}
				}
			}
			// A new tooltip: the element at its source that still says what it said.
			let quote: string | undefined;
			for (const m of looking.added) {
				const value = getAttr(node, m.attr!);
				if (value && value !== m.to) continue;
				if (!(quote ??= quoteOf(node)).startsWith(m.quote ?? '')) continue;
				if (!value) setAttr(node, m.attr!, m.to!);
				note(m, node);
			}
			if (looking.notes.length) {
				const says = startOfText(node, looking.quote);
				for (const m of looking.notes) if (says.startsWith(m.quote!)) anchors.set(m.id, node);
			}
		}
		// After the walk, so the words the edits put back count when finding the original.
		for (const m of dups) {
			const after = m.after ? copies.get(m.after) : originalOf(m, (m.at && by.get(m.at)?.originals) || []);
			if (after?.isConnected) placeCopy(m, after);
		}
	}

	/**
	 * The page's parts at the marks' source lines, kept from one letter typed to the next: gone
	 * through again when a part has come, gone or moved, or a mark is about another line. Never
	 * longer than the typing: a part can get its source with nothing added to the page (Svelte takes
	 * over one drawn on the server, `configureMarkup` names the files another way).
	 */
	let onPage: { lines: Set<string>; parts: Placed[] } | null = null;
	function placedOnPage(by: Map<string, Looking>): Placed[] {
		catchUp();
		if (!onPage || [...by.keys()].some((at) => !onPage!.lines.has(at))) onPage = { lines: new Set(by.keys()), parts: placedIn(document.body, by) };
		return onPage.parts;
	}

	/** The element a duplicate was copied from: its tag at Source that says what it said, else its selector. */
	function originalOf(m: Mark, candidates: Element[]): Element | null {
		const quote = (m.quote ?? '').trim();
		const match = candidates.find((el) => startOfText(el, quote.length).startsWith(quote));
		if (match) return match;
		if (m.at || !m.pick?.selector) return null;
		try {
			const el = document.querySelector(m.pick.selector);
			return el && !inCopy(el) && !isOwnUi(el) ? el : null;
		} catch {
			return null;
		}
	}

	/** Puts the old words back on every node of the marks not in `keep`. */
	function revert(keep: Set<string>) {
		for (const [id, copy] of copies) {
			if (keep.has(id)) continue;
			copy.remove();
			copies.delete(id);
			anchors.delete(id);
		}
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

	/**
	 * A style mark whose part has no source sits only on the part it was made on. `dressed` is the
	 * source of each part that just got its marks' looks.
	 */
	function applyPinned(marks: Mark[], dressed: Map<Node, string>) {
		const styles = marks.filter((m) => m.kind === 'style' && m.styles);
		// Every part it's on drops what it no longer sets: only some part a mark was once on, and isn't about now, hasn't yet.
		const missed = styles.some((m) => !m.at || [...(applied.get(m.id)?.nodes ?? [])].some((node) => node instanceof Element && node.isConnected && dressed.get(node) !== m.at));
		for (const m of styles) {
			const look = lookOf(m);
			const el = anchors.get(m.id);
			if (!m.at && el instanceof Element && el.isConnected) (applyStyle(el, look), note(m, el));
			if (missed) for (const node of applied.get(m.id)?.nodes ?? []) if (node instanceof Element && node.isConnected) applyStyle(node, look);
			styled.set(m.id, look.values.map(([prop]) => prop));
		}
	}

	let typingNow = false;
	function refresh(typing = false) {
		if (!typing || !typingNow) onPage = null;
		typingNow = typing;
		const marks = getMarks();
		const ids = new Set(marks.map((m) => m.id));
		revert(ids);
		for (const id of anchors.keys()) if (!ids.has(id)) anchors.delete(id);
		const dressed = new Map<Node, string>();
		scan(document.body, lookingFor(marks), dressed);
		applyPinned(marks, dressed);
	}

	let queued = new Set<Node>();
	function queue(records: MutationRecord[]) {
		for (const r of records) {
			if (r.attributeName && OWN_ATTRS.includes(r.attributeName)) onPage = null;
			else if (isOwnUi(r.target)) continue;
			else if (r.type === 'childList') {
				onPage = null;
				r.addedNodes.forEach((n) => queued.add(n));
			} else queued.add(r.target);
		}
	}
	function scanQueued() {
		if (queued.size === 0) return;
		const roots = queued;
		queued = new Set();
		const marks = getMarks();
		let search: Search | undefined;
		for (const node of roots) {
			if (!node.isConnected) continue;
			scan(node, (search ??= lookingFor(marks)));
			if (settles(search)) search = undefined;
		}
	}
	const observer = new MutationObserver((records) => {
		queue(records);
		scanQueued();
	});
	/** Takes in what the page has changed up to now; it's scanned in its turn, after this. */
	function catchUp() {
		queue(observer.takeRecords());
		if (queued.size) queueMicrotask(scanQueued);
	}
	observer.observe(document.body, {
		subtree: true,
		childList: true,
		characterData: true,
		attributes: true,
		attributeFilter: ['data-tip', 'title', 'aria-label', 'placeholder', 'alt', ...OWN_ATTRS]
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
		copy: placeCopy,
		copyOf(id) {
			const copy = copies.get(id);
			return copy?.isConnected ? copy : null;
		},
		/** Markup mode is off: the page goes back to its own words. */
		stop() {
			observer.disconnect();
			queued.clear();
			onPage = null;
			revert(new Set());
		}
	};
}
