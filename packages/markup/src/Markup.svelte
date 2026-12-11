<!--
  @component
  Markup mode's toolbar and tools (dev builds only). Mounted by `mountMarkup` in a root of its own
  over the app; an app uses MarkupMode, which mounts it while markup mode is on. A toolbar you can
  drag anywhere, with five tools:
  - Text: click any words in the app and type over them in place.
  - Inspect: click a part to see every word it carries, tooltips and labels included, with where
    it comes from in the source, and change any of them.
  - Tips: every tooltip on screen shows at once. Click one to bring it to the front and change its
    words or pin a note to it; click a control without one to add one.
  - Note: click a part and say what should change.
  - Style: click a part to restyle it as you watch: font (any Google font), size, weight, bold,
    italic, case, alignment, colour, opacity, corners, and every CSS property its styles set (or a
    new one). The change shows on every part its tag makes, as a change to that tag would.
  Duplicate (⌘D, or its button in Inspect and Style) puts a copy of the picked part right after it,
  its words selected to type over: a new element for the source, a mark of its own.
  While a tool is on, clicks pick instead of reaching the app; hold Option (Alt) to use the app, or
  press Esc to put the tool down. Copy for Claude puts every mark on the clipboard as one note.
-->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { ParasolIcon } from '@parasolui/ui/icon';
	import { Button } from '@parasolui/ui/button';
	import { NumberField } from '@parasolui/ui/number-field';
	import { shellTooltip, shellTipped, ShellTooltipHost } from '@parasolui/ui/desktop';
	import { announce } from '@parasolui/ui/a11y';
	import { isMacOs, matchesShortcut } from '@parasolui/ui/shortcut-keys';
	import FontPicker from './FontPicker.svelte';
	import { loadFont } from './fonts';
	import { declaredProps, hasText, pxOf, renderedFamily, rgbToHex, stepNumber } from './computed';
	import { describe, sourceOf, type Source } from './source';
	import { KIND_LABEL, fieldsOf, hasCopy, isCopyText, isOwnUi, quoteOf, readField, setAttr, textField, tipOf, writeField, type Field } from './fields';
	import { copyText as copyWords, familyOf, keepEdits } from './live';
	import { layoutTips } from './tip-layout';
	import { markKind, report, summary } from './report';
	import { COPY_ATTR, followMarkup, markup, markupConfig, newId, saveMarkup, sendSettings, setMarkup, withoutMark, type Mark, type SentMark, type Tool } from './state.svelte';
	import { chainLabel, pickOf, type Pick } from './pick';
	import { snapshotOf } from './snapshot';
	import { dropShot, putShot } from './shots';
	import { STATE_LABEL, clearSent, followAgent, sendMarks, waiting } from './send.svelte';
	import SendSettings from './SendSettings.svelte';

	/** The root markup is mounted in: its own tooltips show for the controls inside it. */
	let { host }: { host: HTMLElement } = $props();

	type Box = { left: number; top: number; width: number; height: number };
	type IconName = string;

	const TOOLS: { id: Tool; label: string; key: string; tip: string; icon: IconName }[] = [
		{ id: 'text', label: 'Text', key: 'T', tip: 'Click any words and type over them', icon: 'lucide:type' },
		{ id: 'inspect', label: 'Inspect', key: 'I', tip: 'See and change every word a part carries: tooltips, labels, placeholders', icon: 'lucide:scan-search' },
		{ id: 'tips', label: 'Tooltips', key: 'P', tip: 'Show every tooltip; click one to change it or add a note, or click a control to add one', icon: 'lucide:message-square' },
		{ id: 'note', label: 'Note', key: 'N', tip: 'Pin a note to a part', icon: 'lucide:sticky-note' },
		{ id: 'style', label: 'Style', key: 'S', tip: 'Restyle a part: font, size, color or any CSS', icon: 'lucide:paintbrush' }
	];
	/** What the Style tool lets you change. */
	const STYLE_PROPS = [
		'font-family',
		'font-size',
		'font-weight',
		'font-style',
		'line-height',
		'letter-spacing',
		'text-decoration-line',
		'text-transform',
		'text-align',
		'color',
		'background-color',
		'opacity',
		'border-radius'
	];
	const COLOR_PROPS = new Set(['color', 'background-color']);
	const CASES: { value: string; tip: string; icon: IconName }[] = [
		{ value: 'none', tip: 'Original Case', icon: 'lucide:case-sensitive' },
		{ value: 'uppercase', tip: 'Uppercase', icon: 'lucide:case-upper' },
		{ value: 'lowercase', tip: 'Lowercase', icon: 'lucide:case-lower' }
	];
	const ALIGNS: { value: string; tip: string; icon: IconName }[] = [
		{ value: 'left', tip: 'Align Left', icon: 'lucide:text-align-start' },
		{ value: 'center', tip: 'Align Center', icon: 'lucide:text-align-center' },
		{ value: 'right', tip: 'Align Right', icon: 'lucide:text-align-end' },
		{ value: 'justify', tip: 'Justify', icon: 'lucide:text-align-justify' }
	];
	/** Its number fields: each one drags by its unit, steps with the arrow keys and applies as it changes. */
	const STYLE_NUMBERS: { prop: string; label: string; min: number; max: number; step: number; unit: string }[] = [
		{ prop: 'font-size', label: 'Size', min: 1, max: 200, step: 1, unit: 'px' },
		{ prop: 'font-weight', label: 'Weight', min: 100, max: 900, step: 100, unit: '' },
		{ prop: 'line-height', label: 'Line height', min: 0, max: 400, step: 1, unit: 'px' },
		{ prop: 'letter-spacing', label: 'Letter spacing', min: -20, max: 50, step: 0.1, unit: 'px' }
	];
	/** A pressed toggle (the tool in hand, Bold on) shows as the kit's open-menu fill. */
	const PRESSED = 'aria-pressed:bg-(--parasol-tint-active) aria-pressed:text-foreground';
	const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];
	/** Duplicate's shortcut, as Figma and Notion have it. */
	const DUPLICATE_KEYS = isMacOs() ? ['⌘', 'D'] : ['Ctrl', 'D'];
	const PANEL_W = 340;
	const EDGE = 8;

	const live = keepEdits(() => markup.marks);

	let hover = $state<{ box: Box; label: string } | null>(null);
	/** Holding Option lets clicks through to the app. */
	let passing = $state(false);
	/** Bumped when the page moves, so pins and boxes follow. */
	let tickN = $state(0);

	// Text tool: the words being typed over, in place.
	// Typing in a copy Duplicate made changes that duplicate mark (`copyId`); in one just made
	// (`fresh`), Esc takes the copy away again.
	let editing = $state<{ field: Field; value: string; start: string; from: string; box: Box; style: string; copyId?: string; fresh?: boolean } | null>(null);
	let editor = $state<HTMLTextAreaElement | null>(null);

	// Inspect tool: the part being looked at and its fields.
	let inspecting = $state<{ el: Element; fields: Field[]; values: string[]; source: Source | null } | null>(null);

	// Style tool: the part being restyled, what it looked like before, and what it has now.
	let styling = $state<{
		el: Element;
		source: Source | null;
		base: Record<string, string>;
		values: Record<string, string>;
		/** The properties its styles set, for the CSS list. */
		declared: string[];
		real: string;
		text: boolean;
		size: number;
	} | null>(null);
	/** Where the styled part was when its panel opened (or the page last moved): the panel stays put while the part grows. */
	let styleAnchor = $state<Box | null>(null);
	let stylePanelH = $state(0);
	/** Where the Style panel was dragged to; null while it sits by its part. */
	let styleAt = $state<{ x: number; y: number } | null>(null);
	$effect(() => {
		if (!styling) styleAt = null;
	});
	/** Drags the Style panel by its header (not its buttons), anywhere in the window. */
	function dragStyle(e: PointerEvent) {
		if (e.button !== 0 || (e.target instanceof Element && e.target.closest('button'))) return;
		const panel = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid="markup-style"]');
		if (!panel) return;
		e.preventDefault();
		const r = panel.getBoundingClientRect();
		const dx = e.clientX - r.left;
		const dy = e.clientY - r.top;
		const handle = e.currentTarget as HTMLElement;
		handle.setPointerCapture(e.pointerId);
		const move = (m: PointerEvent) => {
			styleAt = { x: Math.min(Math.max(EDGE, m.clientX - dx), vw - r.width - EDGE), y: Math.min(Math.max(EDGE, m.clientY - dy), vh - 40) };
		};
		const up = () => {
			handle.removeEventListener('pointermove', move);
			handle.removeEventListener('pointerup', up);
			handle.removeEventListener('pointercancel', up);
		};
		handle.addEventListener('pointermove', move);
		handle.addEventListener('pointerup', up);
		handle.addEventListener('pointercancel', up);
	}
	// The CSS list's new-property row.
	let newProp = $state('');
	let newValue = $state('');

	// Note tool: the note being written, new or one already pinned.
	let noting = $state<{ el: Element | null; id: string | null; text: string; box: Box; tip?: string; pick?: Pick; shot?: Promise<Blob | null>; shotUrl?: string; inner?: Element[] } | null>(null);

	// Tips tool: the tooltip being written, an existing one or a new one.
	let tipEdit = $state<{ el: Element; attr: string; from: string; value: string; start: string; markId: string | null } | null>(null);
	/** Tips brought to the front, last on top. */
	let tipOrder = $state<Element[]>([]);
	/** The part whose tip the pointer is over, outlined. */
	let tipHover = $state<Element | null>(null);
	/** Each tip's measured size, for laying them out apart. */
	const tipSizes = new SvelteMap<Element, { w: number; h: number }>();

	let toolbar = $state<HTMLDivElement | null>(null);
	let dragging = $state(false);
	let vw = $state(innerWidth);
	let vh = $state(innerHeight);

	/** A short word on what just happened ("Copied 3 marks"), shown by the toolbar for a moment. */
	let flash = $state<string | null>(null);
	let flashTimer: ReturnType<typeof setTimeout> | undefined;
	function say(text: string) {
		flash = text;
		announce(text);
		clearTimeout(flashTimer);
		flashTimer = setTimeout(() => (flash = null), 2200);
	}

	$effect(() => {
		JSON.stringify(markup.marks);
		saveMarkup();
		live.refresh();
	});

	const boxOf = (r: DOMRect): Box => ({ left: r.left, top: r.top, width: r.width, height: r.height });

	function textRect(node: Text): DOMRect {
		const range = document.createRange();
		range.selectNodeContents(node);
		return range.getBoundingClientRect();
	}

	/** The words under the pointer, if it's really over them (not just near the end of a line). */
	function textAt(x: number, y: number): Text | null {
		const range = document.caretRangeFromPoint?.(x, y);
		const node = range?.startContainer ?? null;
		if (!isCopyText(node)) return null;
		const r = document.createRange();
		r.selectNodeContents(node);
		for (const rect of r.getClientRects()) {
			if (x >= rect.left - 2 && x <= rect.right + 2 && y >= rect.top - 2 && y <= rect.bottom + 2) return node;
		}
		return null;
	}

	/** The nearest part under the pointer that carries words of its own. */
	function partAt(x: number, y: number): Element | null {
		const under = document.elementFromPoint(x, y);
		if (!under || isOwnUi(under) || under === document.documentElement || under === document.body) return null;
		let el: Element | null = under;
		for (let i = 0; el && i < 6 && el !== document.body; i++, el = el.parentElement) if (hasCopy(el)) return el;
		return under;
	}

	const sourceLabel = (s: Source | null) => (s ? s.at.replace(/:\d+$/, '') : 'no source (built by a library)');

	function hoverAt(x: number, y: number) {
		if (!markup.tool || passing) return (hover = null);
		if (markup.tool === 'text') {
			const t = textAt(x, y);
			if (t) return (hover = { box: boxOf(textRect(t)), label: sourceLabel(sourceOf(t)) });
		}
		const el = markup.tool === 'tips' ? controlAt(x, y) : markup.tool === 'note' ? elementAt(x, y) : partAt(x, y);
		hover = el ? { box: boxOf(el.getBoundingClientRect()), label: hoverLabel(el) } : null;
	}

	/** The element itself under the pointer (the Note tool picks exactly what's under it). */
	function elementAt(x: number, y: number): Element | null {
		const under = document.elementFromPoint(x, y);
		return !under || isOwnUi(under) || under === document.documentElement || under === document.body ? null : under;
	}

	/** What the hover box says: the part, the components it sits in, and its source line. */
	function hoverLabel(el: Element): string {
		const p = pickOf(el);
		const chain = chainLabel(p.chain.slice(0, -1), 3);
		return [describe(el), chain, p.source ?? sourceLabel(sourceOf(el))].filter(Boolean).join(' · ');
	}

	// ——— Marks ———

	const TIP_ATTRS = ['shellTooltip', 'title', 'data-tip'];
	const sameAttr = (a?: string, b?: string) => a === b || (!!a && !!b && TIP_ATTRS.includes(a) && TIP_ATTRS.includes(b));

	/** The edit already made to this field, if any, found by where it is and what it says now. */
	function markFor(f: Field, now: string): Mark | undefined {
		return markup.marks.find((m) => m.kind === 'edit' && m.at === (f.source?.at ?? null) && sameAttr(m.attr, f.attr) && m.to === now);
	}

	async function findLives(m: Mark) {
		if (!markupConfig.find) return;
		try {
			const res = await fetch(`${markupConfig.find}?q=${encodeURIComponent(m.from ?? '')}`);
			if (!res.ok) return;
			const lives: string[] = await res.json();
			const current = markup.marks.find((x) => x.id === m.id);
			if (current) current.lives = lives;
		} catch {
			// Only the dev server answers; without it the note just leaves this out.
		}
	}

	/** Records a field's new words (or drops the mark when they're back to the original). */
	function setField(f: Field, from: string, to: string) {
		writeField(f, to);
		const at = f.source?.at ?? null;
		const i = markup.marks.findIndex((m) => m.kind === 'edit' && m.at === at && sameAttr(m.attr, f.attr) && m.from === from);
		if (to === from) {
			if (i >= 0) markup.marks.splice(i, 1);
			return;
		}
		if (i >= 0) {
			markup.marks[i].to = to;
			return;
		}
		const mark: Mark = {
			id: newId(),
			kind: 'edit',
			field: f.kind,
			attr: f.attr,
			from,
			to,
			element: f.element,
			at,
			usedFrom: f.source?.usedFrom ?? [],
			created: new Date().toISOString()
		};
		markup.marks.push(mark);
		live.pin(mark.id, f.node);
		void findLives(mark);
	}

	function removeMark(id: string) {
		const next = withoutMark(markup.marks, id);
		if (next.length !== markup.marks.length) markup.marks = next;
		if (noting?.id === id) noting = null;
		if (editing?.copyId && !next.some((m) => m.id === editing!.copyId)) editing = null;
		void dropShot(id);
	}

	// ——— Duplicate ———

	/** The duplicate mark whose copy holds `node`, when it's in one. */
	function copyMarkOf(node: Node): Mark | undefined {
		const id = (node instanceof Element ? node : node.parentElement)?.closest(`[${COPY_ATTR}]`)?.getAttribute(COPY_ATTR);
		return id ? markup.marks.find((m) => m.id === id && m.kind === 'duplicate') : undefined;
	}

	/** New words in a copy: its duplicate mark carries them. */
	function typeInCopy(node: Text, value: string, mark: Mark) {
		writeField({ node }, value);
		const copy = live.copyOf(mark.id);
		if (copy) mark.to = copyWords(copy);
	}

	/** The part the words being typed sit in: the nearest one that isn't inline (a paragraph, an item). */
	function blockOf(node: Node): Element | null {
		for (let el = node.parentElement; el && el !== document.body; el = el.parentElement) {
			if (el.hasAttribute(COPY_ATTR) || getComputedStyle(el).display !== 'inline') return el;
		}
		return null;
	}

	/** What Duplicate copies: the part open in Inspect or Style, or the one the words being typed sit in. */
	function duplicateTarget(): Element | null {
		if (inspecting) return inspecting.el;
		if (styling) return styling.el;
		if (editing) return blockOf(editing.field.node);
		return null;
	}

	/** Puts a copy of `target` right after it, its words selected to type over. */
	function duplicate(target: Element): void {
		closeAll();
		// A part inside a copy: the copy is what's duplicated, and the new one goes after it.
		const root = target.closest(`[${COPY_ATTR}]`);
		const source = root ? copyMarkOf(root) : undefined;
		const el = source && root ? root : target;
		const text = copyWords(el);
		const s = source ? null : sourceOf(el);
		const mark: Mark = {
			id: newId(),
			kind: 'duplicate',
			from: text,
			to: text,
			element: source?.element ?? describe(el),
			at: source ? source.at : (s?.at ?? null),
			usedFrom: source ? [...source.usedFrom] : (s?.usedFrom ?? []),
			quote: source ? source.quote : text.slice(0, 40),
			...(source ? { after: source.id } : {}),
			...(source?.pick ? { pick: $state.snapshot(source.pick) } : source ? {} : { pick: pickOf(el) }),
			created: new Date().toISOString()
		};
		const copy = live.copy(mark, el);
		markup.marks.push(mark);
		say('Duplicated');
		const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
		for (let t = walker.nextNode(); t; t = walker.nextNode()) if (isCopyText(t)) return void startEdit(t, true);
		inspect(copy);
	}

	// ——— Text tool ———

	function editorStyle(node: Text): string {
		const cs = getComputedStyle(node.parentElement!);
		return [`font: ${cs.font}`, `letter-spacing: ${cs.letterSpacing}`, `text-transform: ${cs.textTransform}`, `text-align: ${cs.textAlign === 'center' ? 'center' : 'left'}`].join('; ');
	}

	async function startEdit(node: Text, fresh = false) {
		const field = textField(node);
		const now = field.value;
		const copyId = copyMarkOf(node)?.id;
		editing = { field, value: now, start: now, from: copyId ? now : (markFor(field, now)?.from ?? now), box: boxOf(textRect(node)), style: editorStyle(node), copyId, fresh: !!copyId && fresh };
		await tick();
		editor?.focus();
		editor?.select();
	}

	function typeEdit(value: string) {
		if (!editing) return;
		editing.value = value;
		const copyMark = editing.copyId ? markup.marks.find((m) => m.id === editing!.copyId) : undefined;
		if (copyMark) typeInCopy(editing.field.node as Text, value.trim() ? value : editing.start, copyMark);
		else setField(editing.field, editing.from, value.trim() ? value : editing.from);
		editing.box = boxOf(textRect(editing.field.node as Text));
	}

	function endEdit(keep: boolean) {
		if (!editing) return;
		const { copyId, fresh, field, from, start } = editing;
		if (!keep && copyId && fresh) removeMark(copyId);
		else if (!keep && copyId) typeEdit(start);
		else if (!keep) setField(field, from, start);
		editing = null;
	}

	// ——— Inspect tool ———

	function inspect(el: Element) {
		const fields = fieldsOf(el);
		inspecting = { el, fields, values: fields.map((f) => f.value), source: sourceOf(el) };
		hover = null;
	}

	function typeField(i: number, value: string) {
		if (!inspecting) return;
		const f = inspecting.fields[i];
		const now = readField(f);
		const copyMark = f.kind === 'text' ? copyMarkOf(f.node) : undefined;
		if (copyMark) {
			inspecting.values[i] = value;
			return typeInCopy(f.node as Text, value.trim() ? value : now, copyMark);
		}
		const from = originalOf(f, now) ?? now;
		inspecting.values[i] = value;
		setField(f, from, value.trim() ? value : from);
	}

	/** The field's words before any edit, or null while it has none. */
	const originalOf = (f: Field, now: string) => markFor(f, now)?.from ?? null;

	// ——— Style tool ———

	/** The style mark on this part: by its tag when it has a source, else by the part itself. */
	function styleMarkOf(el: Element, source: Source | null): Mark | undefined {
		return markup.marks.find((m) => m.kind === 'style' && (source ? m.at === source.at : !m.at && live.anchor(m.id) === el));
	}

	/** A property's value on the part as the browser draws it; colours as hex, no fill as `transparent`. */
	function computedOf(el: Element, prop: string) {
		const now = getComputedStyle(el).getPropertyValue(prop).trim();
		if (!COLOR_PROPS.has(prop)) return now;
		return /^rgba\([^)]*,\s*0\)$|^transparent$/.test(now) ? 'transparent' : rgbToHex(now);
	}

	function startStyle(el: Element) {
		const source = sourceOf(el);
		const mark = styleMarkOf(el, source);
		const declared = declaredProps(el).filter((p) => !STYLE_PROPS.includes(p));
		const base: Record<string, string> = {};
		const values: Record<string, string> = {};
		for (const prop of new Set([...STYLE_PROPS, ...declared, ...Object.keys(mark?.styles ?? {})])) {
			const now = computedOf(el, prop);
			base[prop] = mark?.styles?.[prop]?.from ?? now;
			values[prop] = mark?.styles?.[prop]?.to ?? now;
		}
		for (const prop of Object.keys(mark?.styles ?? {})) if (!STYLE_PROPS.includes(prop) && !declared.includes(prop)) declared.push(prop);
		const size = Number.parseFloat(getComputedStyle(el).fontSize) || 16;
		styling = { el, source, base, values, declared, real: renderedFamily(base['font-family']), text: hasText(el), size };
		styleAnchor = boxOf(el.getBoundingClientRect());
		newProp = newValue = '';
		hover = null;
	}

	/** Tries `value` for `prop` on the part; its value from before (or an empty one) drops the change. */
	function setStyle(prop: string, value: string) {
		if (!styling) return;
		const { el, source, base } = styling;
		// A property first touched now: what it was is what the part draws before the change.
		if (base[prop] == null) base[prop] = computedOf(el, prop);
		styling.values[prop] = value;
		let mark = styleMarkOf(el, source);
		const v = value.trim();
		if (!v || v === base[prop]) {
			if (!mark?.styles?.[prop]) return;
			delete mark.styles[prop];
			if (!Object.keys(mark.styles).length) removeMark(mark.id);
			return;
		}
		if (!mark) {
			mark = {
				id: newId(),
				kind: 'style',
				styles: {},
				element: describe(el),
				at: source?.at ?? null,
				usedFrom: source?.usedFrom ?? [],
				quote: quoteOf(el),
				created: new Date().toISOString()
			};
			markup.marks.push(mark);
			mark = markup.marks.at(-1)!;
			live.pin(mark.id, el);
		}
		mark.styles![prop] = { from: base[prop], to: v };
	}

	/** Turns a word in a space-separated value (text-decoration-line's) on or off. */
	function toggleWord(prop: string, word: string) {
		if (!styling) return;
		const words = (styling.values[prop] ?? '').split(/\s+/).filter((w) => w && w !== 'none');
		const next = words.includes(word) ? words.filter((w) => w !== word) : [...words, word];
		setStyle(prop, next.join(' ') || 'none');
	}
	const hasWord = (prop: string, word: string) => (styling?.values[prop] ?? '').split(/\s+/).includes(word);
	const isBold = () => Number(styling?.values['font-weight']) >= 600;
	const isItalic = () => /italic|oblique/.test(styling?.values['font-style'] ?? '');
	/** Gives the part a colour where it has none: the one behind it, so nothing jumps until it's changed. */
	function addColor(prop: string) {
		if (!styling) return;
		let at: Element | null = styling.el.parentElement;
		while (at && computedOf(at, prop) === 'transparent') at = at.parentElement;
		const behind = at ? computedOf(at, prop) : 'transparent';
		setStyle(prop, behind.startsWith('#') ? behind : rgbToHex(getComputedStyle(document.body).color));
	}
	/** A corner radius in px, a pill's huge one as the field's top. */
	const radiusOf = (v: string) => Math.min(200, Number.parseFloat(v) || 0);
	const alignOf = (v: string) => ({ start: 'left', end: 'right', '-webkit-center': 'center' })[v] ?? v;

	/** The CSS list: arrow keys step its first number, Shift by 10, Option by 0.1. */
	function stepKey(e: KeyboardEvent, prop: string) {
		if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
		const by = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
		const next = stepNumber(e.currentTarget instanceof HTMLInputElement ? e.currentTarget.value : '', by);
		if (next == null) return;
		e.preventDefault();
		setStyle(prop, next);
	}

	/** Adds the new property row's value, once its name is a property the browser knows. */
	function typeNewValue(value: string) {
		newValue = value;
		const prop = newProp.trim().toLowerCase();
		if (!styling || !prop || !CSS.supports(prop, 'inherit')) return;
		setStyle(prop, value);
	}
	function keepNewProp() {
		const prop = newProp.trim().toLowerCase();
		if (!styling || !prop || !CSS.supports(prop, 'inherit')) return;
		if (!STYLE_PROPS.includes(prop) && !styling.declared.includes(prop)) styling.declared.push(prop);
		newProp = newValue = '';
		document.querySelector<HTMLInputElement>('[data-markup-new-prop]')?.focus();
	}

	/** A number field's value: what it's set to now, in px (or a bare number for weight). */
	function numberOf(prop: string) {
		if (!styling) return 0;
		return pxOf(prop, styling.values[prop], styling.size);
	}

	// Font list: the highlighted family shows on the part before it's picked.
	let previewing: { el: HTMLElement; value: string; priority: string } | null = null;
	function previewFont(family: string | null) {
		const el = styling?.el;
		if (!(el instanceof HTMLElement)) return;
		if (family) {
			previewing ??= { el, value: el.style.getPropertyValue('font-family'), priority: el.style.getPropertyPriority('font-family') };
			void loadFont(family, WEIGHTS);
			el.style.setProperty('font-family', `'${family}'`, 'important');
		} else if (previewing) {
			const p = previewing;
			previewing = null;
			if (p.value) p.el.style.setProperty('font-family', p.value, p.priority);
			else p.el.style.removeProperty('font-family');
		}
	}
	// A preview never outlives its panel.
	$effect(() => {
		void styling?.el;
		return () => previewFont(null);
	});
	function pickFont(family: string) {
		previewing = null;
		void loadFont(family, WEIGHTS);
		setStyle('font-family', `'${family}'`);
	}

	function resetStyle() {
		if (!styling) return;
		const mark = styleMarkOf(styling.el, styling.source);
		if (mark) removeMark(mark.id);
		styling.values = { ...styling.base };
	}

	// ——— Note tool ———

	async function startNote(el: Element | null, id: string | null, text = '', tip?: string, inner: Element[] = []) {
		const box = el ? boxOf(el.getBoundingClientRect()) : { left: vw / 2, top: vh / 2, width: 0, height: 0 };
		if (noting?.shotUrl) URL.revokeObjectURL(noting.shotUrl);
		noting = { el, id, text, box, tip: tip ?? markup.marks.find((m) => m.id === id)?.tip, inner };
		hover = null;
		// A new note on a part records where it is and takes a picture around it.
		if (el && !id) {
			noting.pick = pickOf(el);
			const shot = snapshotOf(el, { color: getComputedStyle(host).getPropertyValue('--ring').trim() || undefined }).catch((): null => null);
			noting.shot = shot;
			const current = noting;
			void shot.then((b): void => {
				if (b && noting === current) noting.shotUrl = URL.createObjectURL(b);
			});
		}
		await tick();
		document.querySelector<HTMLTextAreaElement>('[data-markup-note]')?.focus();
	}

	/** Moves a new note to the part around its part (or back in to the one it came from). */
	function walkNote(out: boolean) {
		if (!noting?.el || noting.id) return;
		const { el, text, tip, inner = [] } = noting;
		if (out) {
			const parent = el.parentElement;
			if (!parent || parent === document.body || isOwnUi(parent)) return;
			void startNote(parent, null, text, tip, [...inner, el]);
		} else if (inner.length) void startNote(inner.at(-1)!, null, text, tip, inner.slice(0, -1));
	}

	/** Ends a note opened for one pick (⌥⇧I): the Note tool goes down again. */
	function endOnce() {
		if (!markup.once) return;
		markup.once = false;
		markup.tool = null;
		saveMarkup();
	}

	function cancelNote() {
		if (noting?.shotUrl) URL.revokeObjectURL(noting.shotUrl);
		noting = null;
		endOnce();
	}

	function saveNote() {
		if (!noting) return;
		const text = noting.text.trim();
		if (noting.id) {
			const m = markup.marks.find((x) => x.id === noting!.id);
			if (m && text) m.note = text;
			else if (m) removeMark(m.id);
		} else if (text && noting.el) {
			const s = sourceOf(noting.el);
			const mark: Mark = {
				id: newId(),
				kind: 'note',
				note: text,
				element: describe(noting.el),
				at: s?.at ?? null,
				usedFrom: s?.usedFrom ?? [],
				quote: (noting.el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40),
				...(noting.tip != null ? { on: 'tooltip' as const, tip: noting.tip } : {}),
				...(noting.pick ? { pick: noting.pick } : {}),
				created: new Date().toISOString()
			};
			markup.marks.push(mark);
			live.pin(mark.id, noting.el);
			void noting.shot?.then(async (b) => {
				if (!b) return;
				await putShot(mark.id, b);
				const m = markup.marks.find((x) => x.id === mark.id);
				if (m) m.shot = true;
			});
		}
		if (noting.shotUrl) URL.revokeObjectURL(noting.shotUrl);
		noting = null;
		endOnce();
	}

	// ——— Tips tool ———

	const MAX_TIPS = 150;
	const CONTROL = 'button, a, [role="button"], [role="tab"], [role="radio"], [role="checkbox"], [role="switch"], [role="option"], input, select, textarea, label, [data-tip]';

	/** Whether some of `el` is on top where it sits, not hidden under another pane or clipped away. */
	function inView(el: Element, r: DOMRect): boolean {
		const points = [
			[r.left + r.width / 2, r.top + r.height / 2],
			[r.left + 3, r.top + 3],
			[r.right - 3, r.bottom - 3]
		];
		for (const [x, y] of points) {
			if (x < 0 || y < 0 || x > vw || y > vh) continue;
			const top = document.elementsFromPoint(x, y).find((n) => !isOwnUi(n));
			if (top && (el === top || el.contains(top))) return true;
		}
		return false;
	}

	/** Every part on screen with a tooltip, and where it is. */
	const tips = $derived.by(() => {
		void tickN;
		if (markup.tool !== 'tips') return [];
		void markup.marks.length;
		const out: { el: Element; text: string; box: Box }[] = [];
		const candidates = new Set<Element>([...shellTipped(), ...document.body.querySelectorAll('[data-tip], [title], button[aria-label], a[aria-label], [role="button"][aria-label]')]);
		for (const el of candidates) {
			if (out.length >= MAX_TIPS) break;
			if (isOwnUi(el)) continue;
			const tip = tipOf(el);
			if (!tip) continue;
			const r = el.getBoundingClientRect();
			if (r.width === 0 || r.height === 0 || r.bottom < 0 || r.right < 0 || r.top > vh || r.left > vw) continue;
			if (!el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) || !inView(el, r)) continue;
			out.push({ el, text: tip.text, box: boxOf(r) });
		}
		return out;
	});

	/** Tips sit above their part, centred, like the app's own; below it near the top of the window. */
	function tipStyle(box: Box, el: Element): string {
		const above = box.top > 34;
		const i = tipOrder.indexOf(el);
		const z = 2147482500 + (i < 0 ? 0 : i + 1);
		return `left: ${box.left + box.width / 2}px; top: ${above ? box.top - 4 : box.top + box.height + 4}px; transform: translate(-50%, ${above ? '-100%' : '0'}); z-index: ${z}`;
	}

	/** Where each tip goes so none overlap, with a line back to its part when it had to move. */
	const tipSpots = $derived.by(() => {
		const shown = tips.filter((t) => t.el !== tipEdit?.el);
		const spots = layoutTips(
			shown.map((t) => {
				const size = tipSizes.get(t.el) ?? { w: Math.min(320, t.text.length * 6.5 + 24), h: 26 };
				return { anchor: t.box, width: size.w, height: size.h };
			}),
			vw,
			vh,
			EDGE
		);
		return shown.map((t, i) => ({ ...t, ...spots[i] }));
	});

	/** Notes a tip's size once it's drawn, so the layout uses its real size. */
	function measureTip(el: Element) {
		return (node: HTMLElement) => {
			const w = node.offsetWidth;
			const h = node.offsetHeight;
			const was = tipSizes.get(el);
			if (!was || was.w !== w || was.h !== h) tipSizes.set(el, { w, h });
		};
	}

	/**
	 * Keeps a tip (or the tip editor) inside the window: nudged sideways, and flipped to the other
	 * side of its part when it would run off the top or bottom, or held at that edge when it can't flip.
	 */
	function onScreen(box: Box) {
		return (node: HTMLElement) => {
			node.style.marginLeft = node.style.marginTop = '0px';
			const r = node.getBoundingClientRect();
			const shift = Math.max(0, EDGE - r.left) + Math.min(0, vw - EDGE - r.right);
			if (shift) node.style.marginLeft = `${shift}px`;
			const below = box.top + box.height + 4;
			const above = box.top - 4 - r.height;
			let top = r.top;
			// Flipped only when it fits there; a part taller than the window keeps it at the near edge.
			if (top < EDGE) top = below + r.height <= vh - EDGE ? below : EDGE;
			else if (r.bottom > vh - EDGE) top = above >= EDGE ? above : vh - EDGE - r.height;
			if (top !== r.top) node.style.marginTop = `${top - r.top}px`;
		};
	}

	function toFront(el: Element) {
		tipOrder = [...tipOrder.filter((x) => x !== el && x.isConnected), el];
	}

	function tipField(el: Element, attr: string): Field {
		return { kind: 'tooltip', node: el, attr, value: readField({ node: el, attr }), source: sourceOf(el), element: describe(el) };
	}

	/** Opens a tip to type in: the part's own, or a new one when it has none. */
	async function startTip(el: Element) {
		closeAll();
		toFront(el);
		const tip = tipOf(el);
		const added = markup.marks.find((m) => m.kind === 'edit' && !m.from && live.anchor(m.id) === el);
		if (tip && !added) {
			const field = tipField(el, tip.attr);
			tipEdit = { el, attr: tip.attr, from: markFor(field, tip.text)?.from ?? tip.text, value: tip.text, start: tip.text, markId: null };
		} else {
			tipEdit = { el, attr: 'data-tip', from: '', value: tip?.text ?? '', start: tip?.text ?? '', markId: added?.id ?? null };
		}
		hover = null;
		await tick();
		const area = document.querySelector<HTMLTextAreaElement>('[data-markup-tip]');
		area?.focus();
		area?.select();
	}

	function typeTip(value: string) {
		if (!tipEdit) return;
		tipEdit.value = value;
		const { el, attr, from } = tipEdit;
		if (from) return setField(tipField(el, attr), from, value.trim() ? value : from);
		// A new tip: the mark follows the words, and goes when they're cleared.
		const text = value.trim();
		const i = markup.marks.findIndex((m) => m.id === tipEdit!.markId);
		if (!text) {
			setAttr(el, attr, null);
			if (i >= 0) markup.marks.splice(i, 1);
			tipEdit.markId = null;
			return;
		}
		setAttr(el, attr, value);
		if (i >= 0) return void (markup.marks[i].to = value);
		const s = sourceOf(el);
		const mark: Mark = {
			id: newId(),
			kind: 'edit',
			field: 'tooltip',
			attr,
			from: '',
			to: value,
			element: describe(el),
			at: s?.at ?? null,
			usedFrom: s?.usedFrom ?? [],
			quote: quoteOf(el),
			created: new Date().toISOString()
		};
		markup.marks.push(mark);
		live.pin(mark.id, el);
		tipEdit.markId = mark.id;
	}

	function endTip(keep: boolean) {
		if (!tipEdit) return;
		if (!keep) typeTip(tipEdit.start);
		tipEdit = null;
	}

	function noteTip() {
		if (!tipEdit) return;
		const { el, value } = tipEdit;
		endTip(true);
		void startNote(el, null, '', tipOf(el)?.text ?? value);
	}

	/** The control under the pointer, for a new tip; else the part with words. */
	function controlAt(x: number, y: number): Element | null {
		const under = document.elementFromPoint(x, y);
		if (!under || isOwnUi(under)) return null;
		return under.closest(CONTROL) ?? partAt(x, y);
	}

	// ——— Picking ———

	function pick(x: number, y: number): void {
		if (markup.tool === 'text') {
			const t = textAt(x, y);
			if (t) return void startEdit(t);
			// No words here: show what the part carries instead (an icon's tooltip, say).
			const el = partAt(x, y);
			if (el) inspect(el);
			return;
		}
		if (markup.tool === 'tips') {
			const ctl = controlAt(x, y);
			if (ctl) void startTip(ctl);
			return;
		}
		const el = partAt(x, y);
		if (!el) return;
		if (markup.tool === 'inspect') inspect(el);
		else if (markup.tool === 'style') startStyle(el);
		else if (markup.tool === 'note') void startNote(elementAt(x, y) ?? el, null);
	}

	function closeAll() {
		endEdit(true);
		endTip(true);
		inspecting = null;
		styling = null;
		if (noting) saveNote();
	}

	function setTool(tool: Tool | null) {
		closeAll();
		markup.tool = markup.tool === tool ? null : tool;
		markup.listOpen = false;
		markup.settingsOpen = false;
		hover = null;
		saveMarkup();
	}

	/** Some windows refuse the clipboard API; the old copy command still works from a click. */
	async function copyText(text: string): Promise<boolean> {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			const area = document.createElement('textarea');
			area.value = text;
			area.style.cssText = 'position: fixed; opacity: 0; pointer-events: none';
			toolbar?.append(area);
			area.select();
			const ok = document.execCommand('copy');
			area.remove();
			return ok;
		}
	}

	async function copyForClaude() {
		closeAll();
		if (!markup.marks.length) return say('Nothing marked yet');
		const n = markup.marks.length;
		if (await copyText(report(markup.marks))) say(`Copied ${n} mark${n === 1 ? '' : 's'} for Claude`);
		else say('Couldn’t reach the clipboard');
	}

	/** What Send will do, in words, from its switches ("Add as tasks and send to agent"). */
	function sendWhat(): string {
		const on = (markupConfig.send?.options ?? []).filter((o) => o.type === 'switch' && sendSettings()[o.id] === true).map((o) => o.label);
		if (!on.length) return 'Nothing is turned on in Send’s settings';
		return on.map((l, i) => (i ? l.charAt(0).toLowerCase() + l.slice(1) : l)).join(' and ');
	}

	async function send() {
		closeAll();
		if (!markup.marks.length) return say('Nothing marked yet');
		const r = await sendMarks();
		if (r.sent && !r.failed) say(`Sent ${r.sent} mark${r.sent === 1 ? '' : 's'}`);
		else if (r.sent) say(`Sent ${r.sent}; ${r.failed} didn’t go${r.error ? `: ${r.error}` : ''}`);
		else say(r.error ? `Couldn’t send: ${r.error}` : 'Nothing was sent');
	}

	/** The source line a picked part came from, for its Copy button. */
	async function copySource(at: string | null | undefined) {
		if (!at) return;
		if (await copyText(at)) say('Source location copied');
	}

	let confirmClear = $state(false);
	function clearMarks() {
		if (!confirmClear) {
			confirmClear = true;
			setTimeout(() => (confirmClear = false), 2500);
			return;
		}
		closeAll();
		for (const m of markup.marks) void dropShot(m.id);
		markup.marks = [];
		confirmClear = false;
		markup.listOpen = false;
	}

	// ——— Toolbar position ———

	const TB_FALLBACK = { w: 420, h: 44 };
	const tbPos = $derived.by(() => {
		const w = toolbar?.offsetWidth ?? TB_FALLBACK.w;
		const h = toolbar?.offsetHeight ?? TB_FALLBACK.h;
		const p = markup.pos ?? { x: (vw - w) / 2, y: vh - h - 16 };
		return { x: Math.min(Math.max(EDGE, p.x), vw - w - EDGE), y: Math.min(Math.max(EDGE, p.y), vh - h - EDGE) };
	});
	const listBelow = $derived(tbPos.y < vh / 2);

	function grab(event: PointerEvent) {
		if (event.button !== 0) return;
		const handle = event.currentTarget as HTMLElement;
		const start = { x: event.clientX, y: event.clientY };
		const from = { ...tbPos };
		handle.setPointerCapture(event.pointerId);
		dragging = true;
		const move = (e: PointerEvent) => (markup.pos = { x: from.x + e.clientX - start.x, y: from.y + e.clientY - start.y });
		const up = () => {
			handle.removeEventListener('pointermove', move);
			handle.removeEventListener('pointerup', up);
			handle.removeEventListener('pointercancel', up);
			dragging = false;
			markup.pos = { ...tbPos };
			saveMarkup();
		};
		handle.addEventListener('pointermove', move);
		handle.addEventListener('pointerup', up);
		handle.addEventListener('pointercancel', up);
	}

	/** The toolbar moves with the arrow keys too (Shift for bigger steps). */
	function nudge(e: KeyboardEvent) {
		const d: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
		const m = d[e.key];
		if (!m) return;
		e.preventDefault();
		const by = e.shiftKey ? 50 : 10;
		markup.pos = { x: tbPos.x + m[0] * by, y: tbPos.y + m[1] * by };
		saveMarkup();
	}

	// ——— Panels ———

	/**
	 * Where a panel of this size sits: beside `box` and clear of it, on the first side with room
	 * (right, left, below, above), inside the window and clear of the toolbar. With room on no side
	 * it takes the roomiest.
	 */
	function place(box: Box, w: number, h: number) {
		const GAP = 20;
		// The toolbar takes a strip off the top or bottom of the window, whichever it's nearer.
		let top0 = EDGE;
		let bottom0 = vh - EDGE;
		const tb = toolbar?.getBoundingClientRect();
		if (tb && tb.height) {
			if (tb.top + tb.height / 2 > vh / 2) bottom0 = Math.min(bottom0, tb.top - EDGE);
			else top0 = Math.max(top0, tb.bottom + EDGE);
		}
		const maxH = bottom0 - top0;
		h = Math.min(h, maxH);
		const right = box.left + box.width + GAP;
		const bottom = box.top + box.height + GAP;
		const room = { right: vw - EDGE - right, left: box.left - GAP - EDGE, below: bottom0 - bottom, above: box.top - GAP - top0 };
		const need = { right: w, left: w, below: h, above: h };
		const sides = ['right', 'left', 'below', 'above'] as const;
		const side = sides.find((s) => room[s] >= need[s]) ?? sides.reduce((a, b) => (room[b] / need[b] > room[a] / need[a] ? b : a));
		const x = (v: number) => Math.min(Math.max(EDGE, v), vw - w - EDGE);
		const y = (v: number) => Math.min(Math.max(top0, v), bottom0 - h);
		const at = { right: [right, box.top], left: [box.left - GAP - w, box.top], below: [box.left, bottom], above: [box.left, box.top - GAP - h] }[side];
		return `left: ${x(at[0])}px; top: ${y(at[1])}px; width: ${w}px; max-height: ${maxH}px`;
	}

	const pins = $derived.by(() => {
		void tickN;
		return markup.marks.map((m, i) => {
			const el = live.anchor(m.id);
			const r = el?.getBoundingClientRect();
			return { m, n: i + 1, at: r && r.width + r.height > 0 ? { x: r.left, y: r.top } : null };
		});
	});

	function openMark(m: Mark) {
		const el = live.anchor(m.id);
		markup.listOpen = false;
		if (m.kind === 'note') void startNote(el, m.id, m.note ?? '');
		else if (el) {
			el.scrollIntoView({ block: 'center' });
			if (m.kind === 'style') startStyle(el);
			else inspect(el);
		}
	}

	const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || t.matches('input, textarea, select'));

	onMount(() => {
		const opts = { capture: true } as const;
		const swallow = (e: Event) => {
			if (!markup.tool || passing || isOwnUi(e.target as Node)) return;
			e.preventDefault();
			e.stopImmediatePropagation();
		};
		const down = (e: PointerEvent) => {
			if (!markup.tool || passing || isOwnUi(e.target as Node)) return;
			swallow(e);
			if (e.button !== 0) return;
			// Finish what's open first; the next click picks.
			if (editing || inspecting || noting || tipEdit || styling) return closeAll();
			pick(e.clientX, e.clientY);
		};
		const move = (e: PointerEvent): void => {
			if (dragging) return;
			if (isOwnUi(e.target as Node)) {
				hover = null;
				return;
			}
			hoverAt(e.clientX, e.clientY);
		};
		// An open dialog pulls focus back into itself; markup's own fields keep it.
		const focus = (e: FocusEvent) => {
			if (isOwnUi(e.target as Node) || (e.type === 'focusout' && isOwnUi(e.relatedTarget as Node))) e.stopImmediatePropagation();
		};
		const key = (e: KeyboardEvent) => {
			passing = e.altKey;
			if (passing) hover = null;
			if (e.type !== 'keydown') return;
			if (e.key === 'Escape') {
				if (editing) endEdit(false);
				else if (tipEdit) endTip(false);
				else if (noting) cancelNote();
				else if (inspecting) inspecting = null;
				else if (styling) styling = null;
				else if (markup.listOpen || markup.settingsOpen) markup.listOpen = markup.settingsOpen = false;
				else if (markup.tool) setTool(null);
				else return;
				e.preventDefault();
				e.stopImmediatePropagation();
				return;
			}
			// A new note moves out to the part around it (⌥↑) and back in (⌥↓), even while typing.
			if (noting?.el && !noting.id && e.type === 'keydown' && e.altKey && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
				e.preventDefault();
				e.stopImmediatePropagation();
				walkNote(e.key === 'ArrowUp');
				return;
			}
			// Duplicate (⌘D), even while typing: the part being looked at, styled or typed in.
			if (matchesShortcut(DUPLICATE_KEYS, e)) {
				const target = duplicateTarget();
				if (target) {
					e.preventDefault();
					e.stopImmediatePropagation();
					duplicate(target);
					return;
				}
			}
			if (inspecting && e.key === 'ArrowUp' && !isTyping(e.target) && inspecting.el.parentElement && inspecting.el.parentElement !== document.body) {
				e.preventDefault();
				inspect(inspecting.el.parentElement);
				return;
			}
			if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
			const tool = TOOLS.find((t) => t.key.toLowerCase() === e.key.toLowerCase());
			if (tool) {
				e.preventDefault();
				e.stopImmediatePropagation();
				setTool(tool.id);
			}
		};
		const bump = () => {
			tickN++;
			vw = innerWidth;
			vh = innerHeight;
			if (editing?.field.node.isConnected) editing.box = boxOf(textRect(editing.field.node as Text));
		};
		const blur = () => (passing = false);
		addEventListener('pointerdown', down, opts);
		for (const t of ['mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu'] as const) addEventListener(t, swallow, opts);
		addEventListener('pointermove', move, { capture: true, passive: true });
		addEventListener('focusin', focus, opts);
		addEventListener('focusout', focus, opts);
		addEventListener('keydown', key, opts);
		addEventListener('keyup', key, opts);
		addEventListener('blur', blur);
		// The page moving takes the Style panel along; the part growing as it's styled, a list in the
		// panel scrolling, or a panel dragged somewhere doesn't.
		const moved = (e: Event) => {
			bump();
			if (e.target instanceof Element && isOwnUi(e.target)) return;
			if (styling && !styleAt) styleAnchor = boxOf(styling.el.getBoundingClientRect());
		};
		addEventListener('scroll', moved, { capture: true, passive: true });
		addEventListener('resize', moved);
		const timer = setInterval(bump, 400);
		const unfollow = followMarkup();
		if (waiting().length) followAgent();
		return () => {
			unfollow();
			removeEventListener('pointerdown', down, opts);
			for (const t of ['mousedown', 'pointerup', 'mouseup', 'click', 'dblclick', 'contextmenu'] as const) removeEventListener(t, swallow, opts);
			removeEventListener('pointermove', move, { capture: true });
			removeEventListener('focusin', focus, opts);
			removeEventListener('focusout', focus, opts);
			removeEventListener('keydown', key, opts);
			removeEventListener('keyup', key, opts);
			removeEventListener('blur', blur);
			removeEventListener('scroll', moved, { capture: true });
			removeEventListener('resize', moved);
			clearInterval(timer);
			clearTimeout(flashTimer);
			live.stop();
		};
	});

	const count = $derived(markup.marks.length);
	// The inspected part's source line and the components it sits in (from the source tags when the dev server adds them).
	const inspectPick = $derived(inspecting ? pickOf(inspecting.el) : null);
	const inspectAt = $derived(inspectPick?.source ?? inspecting?.source?.at ?? null);
	const inspectChain = $derived(inspectPick?.chain ?? []);
	const canSend = !!markupConfig.send;
	const sentList = $derived([...markup.sent].reverse());
	const cursor = $derived(markup.tool && !passing ? (markup.tool === 'text' ? 'text' : 'crosshair') : '');
	$effect(() => {
		document.documentElement.style.cursor = cursor;
		return () => (document.documentElement.style.cursor = '');
	});
	// The app's own tooltip would sit on top of the ones shown here.
	$effect(() => {
		document.documentElement.toggleAttribute('data-markup-tips', markup.tool === 'tips' || !!tipEdit);
		return () => document.documentElement.removeAttribute('data-markup-tips');
	});
</script>

<ShellTooltipHost root={host} />

{#snippet sentRow(m: SentMark)}
	<div class="flex items-start gap-2 rounded-md px-2 py-1.5" data-testid="markup-sent-{m.id}">
		<ParasolIcon name="lucide:check" class="text-muted-foreground mt-0.5 size-4 shrink-0" />
		<span class="min-w-0 flex-1">
			<span class="text-body block break-words">{summary(m)}</span>
			<span class="text-muted-foreground text-caption flex min-w-0 items-center gap-1.5">
				{#if m.task}
					<!-- link-ok: the address of the task the app's own Send just made (an in-app path) -->
					{#if m.task.href}<a class="parasol-focus truncate underline" href={m.task.href} data-testid="markup-sent-task">{m.task.label}</a>{:else}<span class="truncate">{m.task.label}</span>{/if}
				{/if}
				{#if m.agent}<span class="parasol-markup-state shrink-0 rounded px-1" data-state={m.state} data-testid="markup-sent-state">{STATE_LABEL[m.state ?? 'queued']}</span>{/if}
			</span>
			{#if m.message}<span class="text-muted-foreground text-caption block break-words">{m.message}</span>{/if}
		</span>
	</div>
{/snippet}

<!-- What the pointer is over -->
{#if hover && !editing}
	<div class="parasol-markup-hover pointer-events-none fixed z-[2147483000] rounded-sm" style="left: {hover.box.left - 2}px; top: {hover.box.top - 2}px; width: {hover.box.width + 4}px; height: {hover.box.height + 4}px"></div>
	<div
		class="bg-foreground text-background text-caption pointer-events-none fixed z-[2147483001] max-w-[min(420px,90vw)] truncate rounded px-1.5 font-mono"
		style="left: {Math.max(4, hover.box.left)}px; top: {hover.box.top > 22 ? hover.box.top - 20 : hover.box.top + hover.box.height + 4}px"
	>
		{hover.label}
	</div>
{/if}

<!-- Tips tool: every tooltip on screen; click one to bring it to the front and change it -->
{#if tipHover}
	{@const r = tipHover.getBoundingClientRect()}
	<div class="parasol-markup-hover pointer-events-none fixed z-[2147482400] rounded-sm" style="left: {r.left - 2}px; top: {r.top - 2}px; width: {r.width + 4}px; height: {r.height + 4}px"></div>
{/if}
{#if tipSpots.some((t) => t.line)}
	<svg class="pointer-events-none fixed inset-0 z-[2147482450]" width={vw} height={vh} aria-hidden="true">
		{#each tipSpots as t (t.el)}
			{#if t.line}
				<line class="parasol-markup-line" class:on={tipHover === t.el || tipOrder.at(-1) === t.el} class:dim={!!tipHover && tipHover !== t.el} x1={t.line.x1} y1={t.line.y1} x2={t.line.x2} y2={t.line.y2} />
				<circle class="parasol-markup-line" class:on={tipHover === t.el || tipOrder.at(-1) === t.el} class:dim={!!tipHover && tipHover !== t.el} cx={t.line.x2} cy={t.line.y2} r="2" />
			{/if}
		{/each}
	</svg>
{/if}
{#each tipSpots as t (t.el)}
	{@const i = tipOrder.indexOf(t.el)}
	<!-- button-ok: a tooltip drawn over the page that opens its editor, in the tooltip's own look -->
	<button
		type="button"
		class="parasol-markup-bubble text-label pointer-events-auto fixed w-max max-w-xs rounded-md px-2.5 py-1 text-left whitespace-pre-line shadow-md"
		class:front={tipOrder.at(-1) === t.el}
		class:dim={!!tipHover && tipHover !== t.el}
		style="left: {t.left}px; top: {t.top}px; z-index: {2147482500 + (i < 0 ? 0 : i + 1)}"
		{@attach measureTip(t.el)}
		aria-label="Change the tooltip “{t.text}”"
		onpointerenter={() => (tipHover = t.el)}
		onpointerleave={() => tipHover === t.el && (tipHover = null)}
		onclick={() => void startTip(t.el)}
		data-testid="markup-tip">{t.text}</button
	>
{/each}

<!-- The tip being written -->
{#if tipEdit}
	{@const box = (void tickN, boxOf(tipEdit.el.getBoundingClientRect()))}
	<div class="parasol-markup-hover selected pointer-events-none fixed z-[2147483000] rounded-sm" style="left: {box.left - 2}px; top: {box.top - 2}px; width: {box.width + 4}px; height: {box.height + 4}px"></div>
	<div
		class="parasol-markup-bubble front parasol-focus-within text-label pointer-events-auto fixed flex w-max max-w-xs flex-col gap-1 rounded-md p-1.5 shadow-lg"
		style="{tipStyle(box, tipEdit.el)}; z-index: 2147483004"
		{@attach onScreen(box)}
		role="dialog"
		aria-label="Tooltip"
		data-testid="markup-tip-editor"
	>
		<textarea
			data-markup-tip
			class="parasol-markup-tip-field text-label min-w-40 resize-none rounded px-1.5 py-1"
			rows="1"
			aria-label="Tooltip text"
			placeholder="New tooltip"
			value={tipEdit.value}
			oninput={(e) => typeTip(e.currentTarget.value)}
			onkeydown={(e) => {
				if (e.key === 'Enter' && !e.shiftKey) {
					e.preventDefault();
					endTip(true);
				}
			}}
		></textarea>
		<div class="flex items-center gap-1 px-0.5">
			<span class="parasol-markup-tip-muted text-caption min-w-0 flex-1 truncate font-mono">
				{#if tipEdit.from && tipEdit.from !== tipEdit.value}Was “{tipEdit.from}”{:else}{sourceLabel(sourceOf(tipEdit.el))}{/if}
			</span>
			<!-- button-ok: a small button inside the inverted tooltip bubble, in the bubble's colours -->
			<button type="button" class="parasol-markup-tip-btn" {@attach shellTooltip('Add a Note to This Tooltip')} aria-label="Add a note to this tooltip" onclick={noteTip}><ParasolIcon name="lucide:sticky-note" /></button>
		</div>
	</div>
{/if}

<!-- Numbered pins on every mark that's on the page -->
{#each pins as p (p.m.id)}
	{#if p.at}
		<!-- button-ok: a numbered pin on the page, a dot in the mark's colour -->
		<button
			type="button"
			class="parasol-markup-pin text-caption fixed z-[2147483002] flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-semibold tabular-nums shadow-md"
			class:note={p.m.kind === 'note'}
			style="left: {Math.max(10, p.at.x)}px; top: {Math.max(10, p.at.y)}px"
			{@attach shellTooltip(p.m.kind === 'note' ? p.m.note : summary(p.m))}
			aria-label="Mark {p.n}: {markKind(p.m)}"
			onclick={() => openMark(p.m)}>{p.n}</button
		>
	{/if}
{/each}

<!-- Text tool: type over the words in place -->
{#if editing}
	<textarea
		bind:this={editor}
		class="parasol-markup-inline fixed z-[2147483003] resize-none overflow-hidden rounded-sm p-0"
		style="{editing.style}; left: {editing.box.left - 3}px; top: {editing.box.top - 2}px; min-width: {Math.max(24, editing.box.width + 6)}px; max-width: {vw - editing.box.left - EDGE}px; min-height: {editing.box.height + 4}px; padding: 2px 3px"
		rows="1"
		spellcheck="true"
		aria-label="Text"
		value={editing.value}
		oninput={(e) => typeEdit(e.currentTarget.value)}
		onkeydown={(e) => {
			if (e.key === 'Enter' && !e.shiftKey) {
				e.preventDefault();
				endEdit(true);
			}
		}}
		onblur={() => endEdit(true)}
		data-testid="markup-editor"
	></textarea>
	{#if editing.from !== editing.value || editing.fresh}
		<div
			class="bg-popover text-muted-foreground text-caption pointer-events-none fixed z-[2147483003] max-w-[min(420px,90vw)] truncate rounded border px-1.5 py-0.5 shadow-sm"
			style="left: {editing.box.left}px; top: {editing.box.top + editing.box.height + 6}px"
		>
			{editing.fresh ? 'New copy' : `Was “${editing.from}”`} · Enter keeps, Esc {editing.fresh ? 'removes it' : 'undoes'}
		</div>
	{/if}
{/if}

<!-- Inspect tool: every word the part carries -->
{#if inspecting}
	{@const box = boxOf(inspecting.el.getBoundingClientRect())}
	<div class="parasol-markup-hover selected pointer-events-none fixed z-[2147483000] rounded-sm" style="left: {box.left - 2}px; top: {box.top - 2}px; width: {box.width + 4}px; height: {box.height + 4}px"></div>
	<div
		class="parasol-markup-panel bg-popover text-popover-foreground pointer-events-auto fixed z-[2147483004] flex max-h-[min(70vh,560px)] flex-col overflow-hidden rounded-xl border"
		style={place(box, Math.min(PANEL_W, vw - 2 * EDGE), 360)}
		role="dialog"
		aria-label="Inspect"
		data-testid="markup-inspect"
	>
		<div class="flex items-start gap-1 border-b px-3 py-2">
			<div class="min-w-0 flex-1">
				<div class="text-body truncate font-medium">{describe(inspecting.el)}</div>
				<Button
					variant="link"
					size="xs"
					class="text-muted-foreground h-auto max-w-full justify-start truncate px-0 font-mono font-normal"
					{@attach shellTooltip('Copy Source Location')}
					onclick={() => copySource(inspectAt)}
					data-testid="markup-inspect-source"
				>
					{inspectAt ?? 'No source: built by a library'}
				</Button>
				{#if inspectChain.length > 1}
					<div class="text-caption text-muted-foreground truncate" {@attach shellTooltip(inspectChain.join('\n'))}>in {chainLabel(inspectChain.slice(0, -1))}</div>
				{/if}
			</div>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip({ text: 'Parent', keys: '↑' })} aria-label="Inspect its parent" onclick={() => inspecting?.el.parentElement && inspect(inspecting.el.parentElement)}><ParasolIcon name="lucide:arrow-up" /></Button>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip({ text: 'Duplicate', keys: DUPLICATE_KEYS })} aria-label="Duplicate" onclick={() => inspecting && duplicate(inspecting.el)} data-testid="markup-duplicate"><ParasolIcon name="lucide:copy-plus" /></Button>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip('Add Note')} aria-label="Add a note" onclick={() => inspecting && void startNote(inspecting.el, null)}><ParasolIcon name="lucide:sticky-note" /></Button>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip({ text: 'Close', keys: 'Esc' })} aria-label="Close" onclick={() => (inspecting = null)}><ParasolIcon name="lucide:x" /></Button>
		</div>
		<div class="flex-1 space-y-3 overflow-y-auto px-3 py-3">
			{#each inspecting.fields as f, i (i)}
				{@const was = originalOf(f, readField(f))}
				<label class="block space-y-1">
					<span class="text-label flex items-center gap-1.5 font-medium">
						{KIND_LABEL[f.kind]}
						{#if f.attr}<code class="bg-muted text-muted-foreground text-caption rounded px-1">{f.attr}</code>{/if}
						{#if f.source && f.source.at !== inspecting.source?.at}<span class="text-muted-foreground text-caption ml-auto truncate font-mono font-normal">{f.source.at.replace(/:\d+$/, '')}</span>{/if}
					</span>
					<textarea class="parasol-markup-field parasol-focus bg-background text-body w-full resize-none rounded-md border px-2 py-1.5" rows="1" value={inspecting.values[i]} oninput={(e) => typeField(i, e.currentTarget.value)}></textarea>
					{#if was != null}<span class="text-muted-foreground text-caption block truncate">Was “{was}”</span>{/if}
				</label>
			{:else}
				<p class="text-muted-foreground text-body">No words here. Try its parent (↑).</p>
			{/each}
			{#if !tipOf(inspecting.el)}
				<Button variant="outline" size="sm" onclick={() => inspecting && void startTip(inspecting.el)} data-testid="markup-add-tip">Add Tooltip</Button>
			{/if}
		</div>
	</div>
{/if}

<!-- A label and its control, one row, as in design apps. -->
{#snippet row(label: string, tip: string | undefined, testid: string)}
	<span class="text-body w-[6.5rem] shrink-0" data-testid={testid} {@attach shellTooltip(tip)}>{label}</span>
{/snippet}

<!-- A colour row; a part with none (transparent) gets an Add button instead of a swatch. -->
{#snippet colorRow(prop: string, label: string)}
	{@const value = styling?.values[prop] ?? ''}
	{@const was = styling && value !== styling.base[prop] ? `Was ${styling.base[prop]}` : undefined}
	<div class="flex items-center gap-2.5" data-testid="markup-style-{prop}">
		{@render row(label, was, `markup-style-${prop}-label`)}
		{#if value.startsWith('#')}
			<label class="parasol-markup-swatch relative size-7 shrink-0 overflow-hidden rounded-md border" style:background={value}>
				<input type="color" class="absolute inset-0 size-full cursor-pointer opacity-0" aria-label={label} value={value.slice(0, 7)} oninput={(e) => setStyle(prop, e.currentTarget.value)} />
			</label>
			<input
				class="parasol-markup-css parasol-focus bg-muted text-label min-w-0 flex-1 rounded px-1.5 py-1 font-mono uppercase"
				aria-label="{label} hex"
				spellcheck="false"
				autocomplete="off"
				value={value}
				onchange={(e) => /^#[0-9a-f]{3,8}$/i.test(e.currentTarget.value.trim()) && setStyle(prop, e.currentTarget.value.trim().toLowerCase())}
			/>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip('Remove')} aria-label="Remove {label.toLowerCase()}" onclick={() => setStyle(prop, 'transparent')}><ParasolIcon name="lucide:minus" /></Button>
		{:else}
			<span class="text-muted-foreground text-label min-w-0 flex-1 truncate font-mono">{value === 'transparent' ? 'None' : value}</span>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip('Add')} aria-label="Add {label.toLowerCase()}" onclick={() => addColor(prop)}><ParasolIcon name="lucide:plus" /></Button>
		{/if}
	</div>
{/snippet}

<!-- Style tool: restyle a part as you watch -->
{#if styling}
	{@const box = (void tickN, boxOf(styling.el.getBoundingClientRect()))}
	{@const changed = !!styleMarkOf(styling.el, styling.source)}
	{@const was = (prop: string) => (styling && styling.values[prop] !== styling.base[prop] ? `Was ${styling.base[prop]}` : undefined)}
	<div class="parasol-markup-hover selected pointer-events-none fixed z-[2147483000] rounded-sm" style="left: {box.left - 2}px; top: {box.top - 2}px; width: {box.width + 4}px; height: {box.height + 4}px"></div>
	<div
		class="parasol-markup-panel bg-popover text-popover-foreground pointer-events-auto fixed z-[2147483004] flex flex-col overflow-hidden rounded-xl border"
		style={styleAt ? `left: ${styleAt.x}px; top: ${styleAt.y}px; width: ${Math.min(320, vw - 2 * EDGE)}px; max-height: ${vh - styleAt.y - EDGE}px` : place(styleAnchor ?? box, Math.min(320, vw - 2 * EDGE), stylePanelH || 480)}
		bind:offsetHeight={stylePanelH}
		role="dialog"
		aria-label="Style"
		data-testid="markup-style"
	>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="flex shrink-0 cursor-grab touch-none items-start gap-1 border-b px-3 py-2 active:cursor-grabbing" onpointerdown={dragStyle} data-testid="markup-style-handle">
			<div class="min-w-0 flex-1">
				<div class="text-body truncate font-medium">{describe(styling.el)}</div>
				<div class="text-muted-foreground text-caption truncate font-mono">{styling.source?.at ?? 'No source: only this part'}</div>
			</div>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip('Parent')} aria-label="Style its parent" onclick={() => styling?.el.parentElement && styling.el.parentElement !== document.body && startStyle(styling.el.parentElement)}><ParasolIcon name="lucide:arrow-up" /></Button>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip({ text: 'Duplicate', keys: DUPLICATE_KEYS })} aria-label="Duplicate" onclick={() => styling && duplicate(styling.el)} data-testid="markup-style-duplicate"><ParasolIcon name="lucide:copy-plus" /></Button>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip('Reset All')} aria-label="Reset all" disabled={!changed} onclick={resetStyle} data-testid="markup-style-reset"><ParasolIcon name="lucide:rotate-ccw" /></Button>
			<Button variant="ghost" size="icon-sm" {@attach shellTooltip({ text: 'Close', keys: 'Esc' })} aria-label="Close" onclick={() => (styling = null)}><ParasolIcon name="lucide:x" /></Button>
		</div>
		<div class="min-h-0 flex-1 overflow-y-auto">
			{#if styling.text}
				{@const fontWas = styling.values['font-family'] !== styling.base['font-family'] ? styling.real : null}
				<section class="flex flex-col gap-2 border-b px-3 py-3" aria-label="Text">
					<h3 class="text-muted-foreground text-label font-medium">Text</h3>
					<div class="flex items-start gap-2.5">
						{@render row('Font', fontWas != null ? `Was ${fontWas}` : undefined, 'markup-style-font-label')}
						<FontPicker label="Font" value={fontWas != null ? familyOf(styling.values['font-family']) : styling.real} onpick={pickFont} onpreview={previewFont} />
					</div>
					{#each STYLE_NUMBERS as n (n.prop)}
						<div class="flex items-center gap-2.5" data-testid="markup-style-{n.prop}">
							{@render row(n.label, was(n.prop), `markup-style-${n.prop}-label`)}
							<NumberField
								class="min-w-0 flex-1"
								label={n.label}
								min={n.min}
								max={n.max}
								step={n.step}
								unit={n.unit}
								reset={pxOf(n.prop, styling.base[n.prop], styling.size)}
								bind:value={() => numberOf(n.prop), (v) => setStyle(n.prop, `${v}${n.unit}`)}
							/>
						</div>
					{/each}
					<div class="flex items-center gap-2.5">
						{@render row('Format', undefined, 'markup-style-format-label')}
						<div class="flex gap-0.5" role="group" aria-label="Format">
							<Button class={PRESSED} variant="ghost" size="icon-sm" aria-pressed={isBold()} aria-label="Bold" {@attach shellTooltip('Bold')} data-testid="markup-style-bold" onclick={() => setStyle('font-weight', isBold() ? '400' : '700')}><ParasolIcon name="lucide:bold" /></Button>
							<Button class={PRESSED} variant="ghost" size="icon-sm" aria-pressed={isItalic()} aria-label="Italic" {@attach shellTooltip('Italic')} data-testid="markup-style-italic" onclick={() => setStyle('font-style', isItalic() ? 'normal' : 'italic')}><ParasolIcon name="lucide:italic" /></Button>
							<Button class={PRESSED} variant="ghost" size="icon-sm" aria-pressed={hasWord('text-decoration-line', 'underline')} aria-label="Underline" {@attach shellTooltip('Underline')} onclick={() => toggleWord('text-decoration-line', 'underline')}><ParasolIcon name="lucide:underline" /></Button>
							<Button class={PRESSED} variant="ghost" size="icon-sm" aria-pressed={hasWord('text-decoration-line', 'line-through')} aria-label="Strikethrough" {@attach shellTooltip('Strikethrough')} onclick={() => toggleWord('text-decoration-line', 'line-through')}><ParasolIcon name="lucide:strikethrough" /></Button>
						</div>
					</div>
					<div class="flex items-center gap-2.5">
						{@render row('Case', undefined, 'markup-style-case-label')}
						<div class="flex gap-0.5" role="group" aria-label="Case">
							{#each CASES as c (c.value)}
								<Button class={PRESSED} variant="ghost" size="icon-sm" aria-pressed={styling.values['text-transform'] === c.value} aria-label={c.tip} {@attach shellTooltip(c.tip)} onclick={() => setStyle('text-transform', c.value)}><ParasolIcon name={c.icon} /></Button>
							{/each}
						</div>
					</div>
					<div class="flex items-center gap-2.5">
						{@render row('Align', undefined, 'markup-style-align-label')}
						<div class="flex gap-0.5" role="group" aria-label="Align">
							{#each ALIGNS as a (a.value)}
								<Button class={PRESSED} variant="ghost" size="icon-sm" aria-pressed={alignOf(styling.values['text-align']) === a.value} aria-label={a.tip} {@attach shellTooltip(a.tip)} onclick={() => setStyle('text-align', a.value)}><ParasolIcon name={a.icon} /></Button>
							{/each}
						</div>
					</div>
					{@render colorRow('color', 'Color')}
				</section>
			{/if}
			<section class="flex flex-col gap-2 border-b px-3 py-3" aria-label="Fill">
				<h3 class="text-muted-foreground text-label font-medium">Fill</h3>
				{#if !styling.text}
					{@render colorRow('color', 'Color')}
				{/if}
				{@render colorRow('background-color', 'Background')}
				<div class="flex items-center gap-2.5" data-testid="markup-style-opacity">
					{@render row('Opacity', was('opacity'), 'markup-style-opacity-label')}
					<NumberField
						class="min-w-0 flex-1"
						label="Opacity"
						min={0}
						max={100}
						unit="%"
						reset={Math.round(Number(styling.base.opacity) * 100)}
						bind:value={() => Math.round(Number(styling?.values.opacity ?? 1) * 100), (v) => setStyle('opacity', String(v / 100))}
					/>
				</div>
				<div class="flex items-center gap-2.5" data-testid="markup-style-radius">
					{@render row('Corner radius', was('border-radius'), 'markup-style-radius-label')}
					<NumberField
						class="min-w-0 flex-1"
						label="Corner radius"
						min={0}
						max={200}
						unit="px"
						reset={radiusOf(styling.base['border-radius'])}
						bind:value={() => radiusOf(styling?.values['border-radius'] ?? ''), (v) => setStyle('border-radius', `${v}px`)}
					/>
				</div>
			</section>
			<section class="flex flex-col gap-1 px-3 py-3" aria-label="CSS" data-testid="markup-style-css">
				<h3 class="text-muted-foreground text-label mb-1 font-medium">CSS</h3>
				{#each styling.declared as prop (prop)}
					{@const isChanged = styling.values[prop] !== styling.base[prop]}
					<div class="flex items-center gap-1.5" {@attach shellTooltip(was(prop))}>
						<label class="text-muted-foreground text-label w-[8.5rem] shrink-0 truncate font-mono" for="markup-css-{prop}">{prop}</label>
						<input
							id="markup-css-{prop}"
							class="parasol-markup-css parasol-focus bg-muted text-label min-w-0 flex-1 truncate rounded px-1.5 py-1 font-mono"
							class:changed={isChanged}
							spellcheck="false"
							autocomplete="off"
							value={styling.values[prop] ?? ''}
							oninput={(e) => setStyle(prop, e.currentTarget.value)}
							onkeydown={(e) => stepKey(e, prop)}
						/>
						<Button variant="ghost" size="icon-xs" class={isChanged ? '' : 'invisible'} {@attach shellTooltip('Reset')} aria-label="Reset {prop}" onclick={() => styling && setStyle(prop, styling.base[prop])}><ParasolIcon name="lucide:rotate-ccw" /></Button>
					</div>
				{/each}
				<div class="flex items-center gap-1.5">
					<input
						data-markup-new-prop
						class="parasol-markup-css parasol-focus bg-muted text-label w-[8.5rem] shrink-0 truncate rounded px-1.5 py-1 font-mono"
						placeholder="property"
						aria-label="New property"
						spellcheck="false"
						autocomplete="off"
						bind:value={newProp}
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								document.querySelector<HTMLInputElement>('[data-markup-new-value]')?.focus();
							}
						}}
						data-testid="markup-style-new-prop"
					/>
					<input
						data-markup-new-value
						class="parasol-markup-css parasol-focus bg-muted text-label min-w-0 flex-1 truncate rounded px-1.5 py-1 font-mono"
						placeholder="value"
						aria-label="New value"
						spellcheck="false"
						autocomplete="off"
						value={newValue}
						oninput={(e) => typeNewValue(e.currentTarget.value)}
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								keepNewProp();
							} else if (CSS.supports(newProp.trim(), 'inherit')) stepKey(e, newProp.trim().toLowerCase());
						}}
						data-testid="markup-style-new-value"
					/>
					<span class="w-6 shrink-0"></span>
				</div>
			</section>
		</div>
	</div>
{/if}

<!-- Note tool -->
{#if noting}
	{#if noting.el && !noting.id}
		<div class="parasol-markup-hover selected pointer-events-none fixed z-[2147483000] rounded-sm" style="left: {noting.box.left - 2}px; top: {noting.box.top - 2}px; width: {noting.box.width + 4}px; height: {noting.box.height + 4}px"></div>
	{/if}
	<div
		class="parasol-markup-panel bg-popover text-popover-foreground pointer-events-auto fixed z-[2147483004] rounded-xl border p-2"
		style={place(noting.box, Math.min(320, vw - 2 * EDGE), noting.pick ? 260 : 140)}
		role="dialog"
		aria-label="Note"
		data-testid="markup-note"
	>
		{#if noting.tip != null}
			<div class="text-muted-foreground text-label mb-1 truncate px-1">On the tooltip “{noting.tip}”</div>
		{:else if noting.el}<div class="text-muted-foreground text-label mb-1 truncate px-1">{describe(noting.el)}</div>{/if}
		{#if noting.pick}
			{@const p = noting.pick}
			<div class="mb-1.5 flex items-center gap-1 px-1" data-testid="markup-note-pick">
				<div class="min-w-0 flex-1">
					<div class="text-caption truncate font-mono" {@attach shellTooltip(p.source ?? 'No source line')} data-testid="markup-note-source">{p.source ?? 'No source line (built by a library)'}</div>
					{#if p.chain.length > 1}<div class="text-muted-foreground text-caption truncate" {@attach shellTooltip(p.chain.join('\n'))}>in {chainLabel(p.chain.slice(0, -1))}</div>{/if}
				</div>
				<Button variant="ghost" size="icon-sm" disabled={!p.source} {@attach shellTooltip('Copy Source Location')} aria-label="Copy source location" onclick={() => copySource(p.source)} data-testid="markup-copy-source"><ParasolIcon name="lucide:copy" /></Button>
				<Button variant="ghost" size="icon-sm" {@attach shellTooltip({ text: 'Pick the Part Around It', keys: ['⌥', '↑'] })} aria-label="Pick the part around it" onclick={() => walkNote(true)}><ParasolIcon name="lucide:arrow-up" /></Button>
				<Button variant="ghost" size="icon-sm" disabled={!noting.inner?.length} {@attach shellTooltip({ text: 'Back to the Part Inside', keys: ['⌥', '↓'] })} aria-label="Back to the part inside" onclick={() => walkNote(false)}><ParasolIcon name="lucide:arrow-down" /></Button>
			</div>
			{#if noting.shotUrl}<img class="parasol-markup-shot mb-1.5 w-full rounded-md border" src={noting.shotUrl} alt="Screenshot around {describe(noting.el ?? document.body)}" data-testid="markup-note-shot" />{/if}
		{/if}
		<textarea
			data-markup-note
			class="parasol-markup-field parasol-focus bg-background text-body w-full resize-none rounded-md border px-2 py-1.5"
			rows="3"
			aria-label="Note"
			placeholder={noting.tip != null ? 'What should this tooltip say or do?' : 'What should change here?'}
			bind:value={noting.text}
			onkeydown={(e) => {
				if (e.key === 'Enter' && !e.shiftKey) {
					e.preventDefault();
					saveNote();
				}
			}}
		></textarea>
		<div class="mt-1 flex items-center justify-end gap-1">
			{#if noting.id}<Button variant="ghost" size="sm" class="text-destructive-text" onclick={() => noting?.id && removeMark(noting.id)}>Delete</Button>{/if}
			<Button variant="ghost" size="sm" onclick={cancelNote}>Cancel</Button>
			<Button size="sm" onclick={saveNote} data-testid="markup-note-save">Save</Button>
		</div>
	</div>
{/if}

<!-- The toolbar -->
<div
	bind:this={toolbar}
	class="parasol-markup-panel bg-popover text-popover-foreground pointer-events-auto fixed z-[2147483005] flex items-center gap-1 rounded-xl border p-1"
	class:can-send={canSend}
	style="left: {tbPos.x}px; top: {tbPos.y}px"
	role="toolbar"
	aria-label="Markup"
	data-testid="markup-toolbar"
>
	{#if markup.listOpen}
		<div
			class="parasol-markup-panel bg-popover absolute right-0 left-0 flex max-h-[50vh] flex-col overflow-hidden rounded-xl border"
			style={listBelow ? 'top: calc(100% + 6px)' : 'bottom: calc(100% + 6px)'}
			data-testid="markup-list"
		>
			<div class="flex-1 overflow-y-auto p-1">
				{#if canSend}<div class="text-muted-foreground text-label px-2 pt-1 pb-0.5 font-medium">Queue</div>{/if}
				{#each markup.marks as m, i (m.id)}
					<div class="parasol-markup-mark flex items-start gap-1 rounded-md">
						<!-- button-ok: a mark in the list, a row with two lines that opens the mark -->
						<button type="button" class="parasol-focus flex min-w-0 flex-1 items-start gap-2 rounded-md px-2 py-1.5 text-left" onclick={() => openMark(m)}>
							<span class="parasol-markup-pin text-caption mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full font-semibold" class:note={m.kind === 'note'}>{i + 1}</span>
							<span class="min-w-0 flex-1">
								<span class="text-body block break-words">{summary(m)}</span>
								<span class="text-muted-foreground text-caption block truncate">{markKind(m)} · {m.element}{(m.pick?.source ?? m.at) ? ` · ${m.pick?.source ?? m.at?.replace(/:\d+$/, '')}` : ''}</span>
							</span>
						</button>
						<Button variant="ghost" size="icon-sm" class="mt-0.5" {@attach shellTooltip('Remove')} aria-label="Remove mark {i + 1}" onclick={() => removeMark(m.id)}><ParasolIcon name="lucide:x" /></Button>
					</div>
				{:else}
					<p class="text-muted-foreground text-body px-2 py-3">No marks yet. Pick a tool and click the app.</p>
				{/each}
				{#if canSend && sentList.length}
					<div class="text-muted-foreground text-label mt-1 flex items-center border-t px-2 pt-2 pb-0.5 font-medium">
						<span class="flex-1">Sent</span>
						<Button variant="ghost" size="xs" class="text-muted-foreground" onclick={clearSent} data-testid="markup-clear-sent">Clear</Button>
					</div>
					{#each sentList as m (m.id)}
						{@render sentRow(m)}
					{/each}
				{/if}
			</div>
			{#if count}
				<div class="flex justify-end border-t p-1">
					<Button variant="ghost" size="sm" class="text-destructive-text" onclick={clearMarks}>{confirmClear ? 'Click Again to Clear All' : 'Clear All'}</Button>
				</div>
			{/if}
		</div>
	{/if}
	{#if markup.settingsOpen && canSend}
		<div
			class="parasol-markup-panel bg-popover absolute right-0 w-[min(320px,calc(100vw-16px))] rounded-xl border p-3"
			style={listBelow ? 'top: calc(100% + 6px)' : 'bottom: calc(100% + 6px)'}
			role="dialog"
			aria-label="Send settings"
			data-testid="markup-send-panel"
		>
			<div class="text-label mb-2 font-medium">When you send</div>
			<SendSettings inline />
		</div>
	{/if}

	<!-- button-ok: the toolbar's drag handle; arrow keys move it too -->
	<button
		type="button"
		class="parasol-focus text-muted-foreground flex h-8 w-5 items-center justify-center rounded-md"
		class:cursor-grab={!dragging}
		class:cursor-grabbing={dragging}
		style="touch-action: none"
		{@attach shellTooltip('Drag to Move')}
		aria-label="Move the toolbar"
		onpointerdown={grab}
		onkeydown={nudge}
	>
		<ParasolIcon name="lucide:grip-vertical" class="size-4" />
	</button>
	<div class="flex gap-0.5" role="group" aria-label="Tool">
		{#each TOOLS as t (t.id)}
			<Button
				variant="ghost"
				size="sm"
				class="h-8 px-2.5 {PRESSED}"
				aria-pressed={markup.tool === t.id}
				{@attach shellTooltip({ text: `${t.label}: ${t.tip}`, keys: t.key })}
				aria-label={t.label}
				onclick={() => setTool(t.id)}
				data-testid="markup-tool-{t.id}"
			>
				<ParasolIcon name={t.icon} class="size-4" /><span class="parasol-markup-tool-label">{t.label}</span>
			</Button>
		{/each}
	</div>
	<div class="bg-border mx-0.5 h-5 w-px"></div>
	<Button
		variant="ghost"
		size="sm"
		class="h-8 px-2.5 tabular-nums"
		aria-expanded={markup.listOpen}
		{@attach shellTooltip('Marks')}
		aria-label="{count} marks"
		onclick={() => {
			markup.listOpen = !markup.listOpen;
			markup.settingsOpen = false;
		}}
		data-testid="markup-count"
	>
		<ParasolIcon name="lucide:list" class="size-4" />{count}
	</Button>
	{#if canSend}
		<Button variant="ghost" size="icon-sm" class="size-8" disabled={!count} {@attach shellTooltip('Copy for Claude: every mark as one note')} aria-label="Copy for Claude" onclick={copyForClaude} data-testid="markup-copy">
			<ParasolIcon name="lucide:clipboard-copy" class="size-4" />
		</Button>
		<Button size="sm" class="h-8 px-2.5" disabled={!count || markup.sending} {@attach shellTooltip(`${markupConfig.send?.label ?? 'Send'}: ${sendWhat()}`)} aria-label={markupConfig.send?.label ?? 'Send'} onclick={send} data-testid="markup-send">
			<ParasolIcon name={markup.sending ? 'lucide:loader-circle' : 'lucide:send'} class="size-4 {markup.sending ? 'animate-spin' : ''}" /><span class="parasol-markup-tool-label">{markupConfig.send?.label ?? 'Send'}</span>
		</Button>
		<Button
			variant="ghost"
			size="icon-sm"
			class="size-8 {PRESSED}"
			aria-pressed={markup.settingsOpen}
			{@attach shellTooltip('Send Settings')}
			aria-label="Send settings"
			onclick={() => {
				markup.settingsOpen = !markup.settingsOpen;
				markup.listOpen = false;
			}}
			data-testid="markup-send-settings-button"><ParasolIcon name="lucide:settings-2" /></Button
		>
	{:else}
		<Button size="sm" class="h-8 px-2.5" disabled={!count} {@attach shellTooltip('Copy every mark as one note for Claude')} aria-label="Copy for Claude" onclick={copyForClaude} data-testid="markup-copy">
			<ParasolIcon name="lucide:clipboard-copy" class="size-4" /><span class="parasol-markup-tool-label">Copy for Claude</span>
		</Button>
	{/if}
	<Button variant="ghost" size="icon-sm" class="size-8" {@attach shellTooltip({ text: 'Turn Off Markup (your marks stay)', keys: ['⌥', '⇧', 'M'] })} aria-label="Turn off markup" onclick={() => setMarkup(false)} data-testid="markup-off"><ParasolIcon name="lucide:x" /></Button>
</div>
{#if (passing && markup.tool) || flash}
	<div class="bg-foreground text-background text-label pointer-events-none fixed z-[2147483005] rounded px-2 py-0.5" style="left: {tbPos.x + 8}px; top: {tbPos.y - 26}px" role="status" data-testid="markup-flash">
		{flash ?? 'Using the app'}
	</div>
{/if}

<style>
	.parasol-markup-hover {
		background: color-mix(in oklab, var(--ring) 18%, transparent);
		box-shadow: 0 0 0 1.5px var(--ring);
	}
	.parasol-markup-hover.selected {
		background: color-mix(in oklab, var(--ring) 10%, transparent);
		box-shadow: 0 0 0 2px var(--ring);
	}
	.parasol-markup-panel {
		box-shadow: var(--parasol-shadow-part-tools-list);
	}
	.parasol-markup-inline {
		field-sizing: content;
		color: var(--foreground);
		background: var(--background);
		box-shadow:
			0 0 0 2px var(--ring),
			var(--parasol-shadow-part-float-bar);
	}
	.parasol-markup-bubble {
		background: var(--foreground);
		color: var(--background);
		opacity: 0.92;
	}
	.parasol-markup-bubble:hover,
	.parasol-markup-bubble:focus-within,
	.parasol-markup-bubble.front {
		opacity: 1;
	}
	/* The tip brought to the front stands out by its fill; the rest stay a little see-through. */
	.parasol-markup-bubble.front {
		background: color-mix(in oklab, var(--foreground) 88%, var(--ring));
	}
	.parasol-markup-line {
		stroke: var(--foreground);
		fill: var(--foreground);
		stroke-width: 1;
		opacity: 0.45;
	}
	.parasol-markup-line.on {
		stroke: var(--ring);
		fill: var(--ring);
		stroke-width: 1.5;
		opacity: 1;
	}
	/* While one tip is hovered the rest fade, so its line is easy to follow. */
	.parasol-markup-bubble.dim,
	.parasol-markup-line.dim {
		opacity: 0.1;
	}
	.parasol-markup-tip-field {
		field-sizing: content;
		max-width: 18rem;
		color: var(--foreground);
		background: var(--background);
	}
	.parasol-markup-tip-muted {
		color: color-mix(in oklab, var(--background) 70%, transparent);
	}
	.parasol-markup-tip-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.5rem;
		height: 1.5rem;
		flex-shrink: 0;
		border-radius: var(--radius-sm);
		color: color-mix(in oklab, var(--background) 80%, transparent);
	}
	.parasol-markup-tip-btn:hover,
	.parasol-markup-tip-btn:focus-visible {
		background: color-mix(in oklab, var(--background) 18%, transparent);
		color: var(--background);
	}
	.parasol-markup-tip-btn :global(svg) {
		width: 0.875rem;
		height: 0.875rem;
	}
	:global(html[data-markup-tips] [data-slot='tooltip-content']) {
		display: none;
	}
	.parasol-markup-pin {
		background: var(--ring);
		color: var(--background);
	}
	.parasol-markup-pin.note {
		background: var(--parasol-hue-amber);
		color: var(--foreground);
	}
	.parasol-markup-field {
		field-sizing: content;
		min-height: 2rem;
	}
	.parasol-markup-mark:hover {
		background: var(--parasol-tint-hover);
	}
	.parasol-markup-css.changed {
		color: var(--foreground);
		font-weight: 600;
	}
	/* The tools show their names when the window has room for them (Send's buttons take some). */
	.parasol-markup-tool-label {
		display: none;
	}
	@media (min-width: 640px) {
		.parasol-markup-tool-label {
			display: inline;
		}
		.can-send .parasol-markup-tool-label {
			display: none;
		}
	}
	@media (min-width: 860px) {
		.can-send .parasol-markup-tool-label {
			display: inline;
		}
	}
	.parasol-markup-shot {
		max-height: 160px;
		object-fit: contain;
		background: var(--muted);
	}
	.parasol-markup-state {
		background: var(--muted);
		color: var(--foreground);
	}
	.parasol-markup-state[data-state='done'] {
		background: color-mix(in oklab, var(--parasol-hue-green) 25%, transparent);
	}
	.parasol-markup-state[data-state='fixing'],
	.parasol-markup-state[data-state='picked up'] {
		background: color-mix(in oklab, var(--ring) 22%, transparent);
	}
</style>
