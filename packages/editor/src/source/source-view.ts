/**
 * The Markdown source editor itself: CodeMirror 6 with the Markdown language (GitHub's flavour,
 * raw HTML in it highlighted as HTML), search, wrapped lines and the kit's colours. Only
 * MarkdownSource.svelte imports this, and only with `import()`, so CodeMirror is its own chunk and
 * an app that never shows the source never loads it.
 *
 * Every color is a token, so a theme change restyles it with no rebuild.
 */
import { Compartment, EditorState, Transaction, type Extension, type Text } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLine, keymap, placeholder as placeholderText } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from '@codemirror/commands'
import { closeSearchPanel, highlightSelectionMatches, openSearchPanel, search, searchKeymap, searchPanelOpen } from '@codemirror/search'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { tags as t } from '@lezer/highlight'
import type { MarkdownSourceHandle, MarkdownSourceOptions } from './types'

/** The Markdown's own colours: marks muted, headings and links in the syntax colours, HTML as HTML. */
export const sourceHighlight = HighlightStyle.define([
	{ tag: t.heading, color: 'var(--parasol-code-syntax-title)', fontWeight: '600' },
	{ tag: [t.processingInstruction, t.contentSeparator, t.meta], color: 'var(--muted-foreground)' },
	{ tag: t.strong, fontWeight: '600' },
	{ tag: t.emphasis, fontStyle: 'italic' },
	{ tag: t.strikethrough, textDecoration: 'line-through' },
	{ tag: [t.link, t.url], color: 'var(--parasol-code-syntax-attr)' },
	{ tag: t.monospace, color: 'var(--parasol-code-syntax-string)' },
	{ tag: t.quote, color: 'var(--muted-foreground)' },
	{ tag: [t.comment, t.blockComment], color: 'var(--parasol-code-syntax-comment)', fontStyle: 'italic' },
	{ tag: [t.tagName, t.angleBracket], color: 'var(--parasol-code-syntax-keyword)' },
	{ tag: t.attributeName, color: 'var(--parasol-code-syntax-attr)' },
	{ tag: t.attributeValue, color: 'var(--parasol-code-syntax-string)' },
	{ tag: [t.labelName, t.character, t.escape], color: 'var(--parasol-code-syntax-number)' },
])

/**
 * A code file's colors (`language`), from the theme's code syntax tokens as a code block uses them:
 * keywords and types, strings, numbers and constants, comments, function and class names, and
 * properties and attributes. A language given with its own `syntaxHighlighting` is colored by that
 * instead (this one is a fallback).
 */
export const codeHighlight = HighlightStyle.define([
	{ tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword, t.typeName, t.className, t.namespace, t.self, t.null, t.bool, t.atom], color: 'var(--parasol-code-syntax-keyword)' },
	{ tag: [t.string, t.special(t.string), t.regexp, t.inserted], color: 'var(--parasol-code-syntax-string)' },
	{ tag: [t.number, t.integer, t.float, t.unit, t.escape, t.character, t.constant(t.variableName)], color: 'var(--parasol-code-syntax-number)' },
	{ tag: [t.comment, t.lineComment, t.blockComment, t.docComment, t.meta, t.deleted], color: 'var(--parasol-code-syntax-comment)' },
	{ tag: t.comment, fontStyle: 'italic' },
	{ tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName)), t.definition(t.className), t.heading, t.tagName, t.macroName], color: 'var(--parasol-code-syntax-title)' },
	{ tag: [t.propertyName, t.attributeName, t.labelName, t.special(t.variableName)], color: 'var(--parasol-code-syntax-attr)' },
	{ tag: [t.link, t.url], color: 'var(--parasol-code-syntax-attr)', textDecoration: 'underline' },
	{ tag: t.strong, fontWeight: '600' },
	{ tag: t.emphasis, fontStyle: 'italic' },
	{ tag: t.invalid, textDecoration: 'underline wavy' },
])

/** Markdown (GitHub's flavour, raw HTML as HTML) in the Markdown colors: the language without `language`. */
const markdownSource: Extension = [markdown({ base: markdownLanguage }), syntaxHighlighting(sourceHighlight)]

/** A `language`, or Markdown without one. A language without colors of its own takes the code colors. */
const languageOf = (language: Extension | undefined): Extension => (language === undefined ? markdownSource : [language, syntaxHighlighting(codeHighlight, { fallback: true })])

/**
 * The page's look: the page's own background and text colour, the text size and line spacing the
 * app's text settings give the rich page (`--parasol-editor-scale`, `--parasol-editor-line`), and the
 * monospaced font (or the page's, `font: 'text'`). The column is the host's: the editor fills it.
 */
export const sourceTheme = EditorView.theme({
	'&': { color: 'var(--foreground)', backgroundColor: 'transparent', fontSize: 'calc(var(--parasol-type-page-body, 16px) * var(--parasol-editor-scale, 1) * 0.9)' },
	'&.cm-focused': { outline: 'none' },
	'.cm-scroller': { fontFamily: 'var(--parasol-source-font)', lineHeight: 'var(--parasol-source-line)' },
	'.cm-content': { caretColor: 'var(--foreground)', padding: '0' },
	'.cm-line': { padding: '0' },
	'.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--foreground)' },
	'.cm-activeLine': { backgroundColor: 'transparent' },
	'&.cm-focused .cm-activeLine': { backgroundColor: 'var(--parasol-code-well)', boxShadow: '-4px 0 0 var(--parasol-code-well), 4px 0 0 var(--parasol-code-well)' },
	'&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'color-mix(in oklab, var(--primary) 28%, transparent) !important' },
	'.cm-selectionMatch': { backgroundColor: 'color-mix(in oklab, var(--primary) 14%, transparent)' },
	'.cm-searchMatch': { backgroundColor: 'color-mix(in oklab, var(--primary) 22%, transparent)', borderRadius: '2px' },
	'.cm-searchMatch-selected': { backgroundColor: 'color-mix(in oklab, var(--primary) 40%, transparent)' },
	'.cm-placeholder': { color: 'var(--muted-foreground)' },
	// An app's own gutters (`extensions`: line numbers, folding) sit on the page, numbers muted.
	'.cm-gutters': { backgroundColor: 'transparent', color: 'var(--subtle-foreground)', border: 'none', paddingInlineEnd: 'calc(var(--spacing, 0.25rem) * 3)' },
	'.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--muted-foreground)' },
	// The find bar: on the page's bar line, the kit's fields and buttons.
	'.cm-panels': { backgroundColor: 'var(--popover)', color: 'var(--popover-foreground)' },
	'.cm-panels.cm-panels-top': { border: '1px solid var(--border)', borderRadius: 'var(--radius-md, 6px)', marginBottom: '8px' },
	'.cm-panel.cm-search': { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 6px', padding: '6px 8px', fontSize: 'var(--parasol-type-label, 12px)', fontFamily: 'var(--font-sans, system-ui)', lineHeight: '1.4' },
	'.cm-panel.cm-search br': { display: 'none' },
	'.cm-panel.cm-search .cm-textfield': { height: '26px', margin: '0', padding: '0 8px', fontSize: 'inherit', color: 'var(--foreground)', backgroundColor: 'color-mix(in srgb, var(--foreground) 5%, transparent)', border: '1px solid transparent', borderRadius: 'var(--radius-md, 6px)', outline: 'none' },
	'.cm-panel.cm-search .cm-textfield:focus-visible': { borderColor: 'var(--input-focus, var(--ring))', boxShadow: '0 0 0 3px var(--input-ring, transparent)' },
	'.cm-panel.cm-search .cm-button': { height: '26px', margin: '0', padding: '0 8px', fontSize: 'inherit', color: 'var(--foreground)', backgroundImage: 'none', backgroundColor: 'transparent', border: '1px solid var(--border)', borderRadius: 'var(--radius-md, 6px)', textTransform: 'capitalize' },
	'.cm-panel.cm-search .cm-button:hover': { backgroundColor: 'var(--parasol-tint-hover, color-mix(in srgb, var(--foreground) 7%, transparent))' },
	'.cm-panel.cm-search .cm-button:focus-visible': { outline: '2px solid var(--ring)', outlineOffset: '1px' },
	'.cm-panel.cm-search label': { display: 'inline-flex', alignItems: 'center', gap: '4px', margin: '0', color: 'var(--muted-foreground)', textTransform: 'capitalize' },
	'.cm-panel.cm-search input[type=checkbox]': { accentColor: 'var(--primary)', margin: '0' },
	'.cm-panel.cm-search button[name=close]': { position: 'static', marginLeft: 'auto', padding: '0 6px', fontSize: '16px', lineHeight: '1', color: 'var(--muted-foreground)', background: 'none', border: 'none', cursor: 'pointer' },
})

/**
 * Spell check, autocorrect and capitals. With a mouse and keyboard autocorrect is off, so Markdown's
 * marks stay as typed. On a touch screen with spell check on, the phone's keyboard keeps both:
 * there's no right-click for suggestions, and autocorrect is how a phone fixes a word.
 */
function spelling(on: boolean): Record<string, string> {
	const touch = on && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
	return { spellcheck: on ? 'true' : 'false', autocorrect: touch ? 'on' : 'off', autocapitalize: touch ? 'sentences' : 'off' }
}

type ExtensionOptions = Pick<MarkdownSourceOptions, 'label' | 'wrap' | 'spellcheck' | 'readOnly' | 'placeholder' | 'onchange' | 'language' | 'extensions'>

/** The extensions of the source editor (without the document): exported for an app's own CodeMirror. */
export function sourceExtensions(o: ExtensionOptions): Extension[] {
	return withSlots(o, languageOf(o.language), o.extensions ?? [], (doc) => o.onchange?.(doc.toString()))
}

/**
 * The editor's extensions with the language and the app's own in the given slots (compartments, in
 * createSourceView). `changed` gets the document and not its text: making the text of a long file is
 * most of what a letter costs.
 */
function withSlots(o: ExtensionOptions, language: Extension, own: Extension, changed: (doc: Text) => void): Extension[] {
	return [
		history(),
		drawSelection(),
		highlightActiveLine(),
		highlightSelectionMatches(),
		search({ top: true }),
		language,
		sourceTheme,
		o.wrap === false ? [] : EditorView.lineWrapping,
		o.placeholder ? placeholderText(o.placeholder) : [],
		EditorState.readOnly.of(!!o.readOnly),
		EditorView.editable.of(!o.readOnly),
		EditorView.contentAttributes.of({ 'aria-label': o.label, 'aria-multiline': 'true', ...spelling(o.spellcheck !== false) }),
		// Tab indents (a list item, a code block). A keyboard user leaves with Escape, then Tab:
		// CodeMirror's own way out (its "tab focus mode" for one key), so the editor is no trap.
		keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
		EditorView.updateListener.of((u) => {
			// A change that came in from outside (`setText`, shared) isn't handed back: it's theirs.
			if (u.transactions.some((tr) => tr.docChanged && !tr.annotation(Transaction.remote))) changed(u.state.doc)
		}),
		own,
	]
}

/** The line at a point of the window (client y), 1-based, and how far down it the point is (0..1). */
export function lineAtY(view: EditorView, clientY: number): { line: number; into: number } {
	const block = view.lineBlockAtHeight(clientY - view.documentTop)
	const line = view.state.doc.lineAt(block.from).number
	const into = block.height > 0 ? Math.min(1, Math.max(0, (clientY - view.documentTop - block.top) / block.height)) : 0
	return { line, into }
}

/** Where a line is in the window: its top (client y) and its height (wrapped lines included). */
export function lineBox(view: EditorView, line: number): { top: number; height: number } {
	const doc = view.state.doc
	const n = Math.min(Math.max(1, Math.round(line)), doc.lines)
	const block = view.lineBlockAt(doc.line(n).from)
	return { top: view.documentTop + block.top, height: block.height }
}

/** The one change that turns `a` into `b`: what lies between their common start and common end. */
export function textChange(a: string, b: string): { from: number; to: number; insert: string } {
	const max = Math.min(a.length, b.length)
	let start = 0
	while (start < max && a.charCodeAt(start) === b.charCodeAt(start)) start++
	let end = 0
	while (end < max - start && a.charCodeAt(a.length - 1 - end) === b.charCodeAt(b.length - 1 - end)) end++
	return { from: start, to: a.length - end, insert: b.slice(start, b.length - end) }
}

/** How much of the two is the same at their starts and ends, as a share of the longer (0..1). */
function alike(a: string, b: string): number {
	const { from, to } = textChange(a, b)
	return (from + a.length - to) / Math.max(1, a.length, b.length)
}

/** How long an app may take to hand back a text it was given: an earlier one coming in before then is a save finishing. */
const SAVE_ECHO = 10_000

/** Most texts to remember as handed out: they share their lines with the document, so each is small. */
const GIVEN = 500

/** Makes the editor in `parent` and gives back its handle and a way to take it down. */
export function createSourceView(
	parent: HTMLElement,
	o: MarkdownSourceOptions,
): { view: EditorView; handle: MarkdownSourceHandle; setText(text: string): void; setLanguage(language: Extension | undefined): void; setExtensions(extensions: Extension | undefined): void; destroy(): void } {
	// The language and the app's own extensions each sit in a compartment: a new one swaps in
	// without a new editor, so the text, caret, scroll and undo stay.
	const languageSlot = new Compartment()
	const ownSlot = new Compartment()
	let language = o.language
	let own = o.extensions
	// CodeMirror's own lines end in \n: a file whose lines end the Windows way is handed back that way.
	let eol = '\n'
	const read = (text: string): string => {
		const windows = text.split('\r\n').length - 1
		eol = windows > text.split('\n').length - 1 - windows ? '\r\n' : '\n'
		return text.replace(/\r\n?/g, '\n')
	}
	const write = (doc: Text): string => (eol === '\n' ? doc.toString() : doc.toString().replaceAll('\n', eol))
	/** The text the app last gave or took back (or the document of it), and what it was handed since (or, saving, a moment ago). */
	let agreed: string | Text = read(o.value)
	let given: { doc: Text; at: number; taken?: boolean }[] = []
	/** The text last made for the app, and the document and line endings it's of: most apps give it straight back as `value`. */
	let handed: { doc: Text; text: string; eol: string } | null = null
	const hand = () => {
		const doc = view.state.doc
		given.push({ doc, at: Date.now() })
		if (given.length > GIVEN) given.shift()
		const onchange = o.onchange
		if (!onchange) return
		handed = { doc, text: write(doc), eol }
		onchange(handed.text)
	}
	/** The app has this one of `given` (its index, -1 for none), so it has all those before it. */
	const take = (k: number) => {
		const before = Date.now() - SAVE_ECHO
		given = given.map((g, i) => (i <= k ? { ...g, taken: true } : g)).filter((g) => !g.taken || g.at > before)
	}
	const all = () => withSlots(o, languageSlot.of(languageOf(language)), ownSlot.of(own ?? []), hand)
	const view = new EditorView({ parent, state: EditorState.create({ doc: agreed, extensions: all() }) })
	const handle: MarkdownSourceHandle = {
		get text() {
			return write(view.state.doc)
		},
		get lines() {
			return view.state.doc.lines
		},
		focus: () => view.focus(),
		find() {
			view.focus()
			if (searchPanelOpen(view.state)) closeSearchPanel(view)
			openSearchPanel(view)
		},
		lineAtY: (y) => lineAtY(view, y),
		lineBox: (n) => lineBox(view, n),
		select(line, column = 0) {
			const doc = view.state.doc
			const l = doc.line(Math.min(Math.max(1, Math.round(line)), doc.lines))
			view.dispatch({ selection: { anchor: Math.min(l.from + Math.max(0, column), l.to) } })
		},
		view,
	}
	return {
		view,
		handle,
		/**
		 * New text from outside. A text this editor handed out, coming back once more was typed, is a
		 * save finishing: it changes nothing. Another version of this text comes in as the part that
		 * differs, outside the undo history, with what was typed and not taken yet kept: where both
		 * changed the same place, theirs shows and Undo brings back what was typed. A text that is mostly
		 * another one (another file) replaces the document and its undo.
		 */
		setText(raw) {
			// The text just handed over, given straight back: known without reading it through again.
			if (handed?.doc === view.state.doc && handed.eol === eol && handed.text === raw && (eol === '\r\n' || !raw.includes('\r'))) {
				// A file of one line has no line ending of its own (as `read` finds it).
				if (handed.doc.lines === 1) eol = '\n'
				agreed = handed.doc
				return take(given.findLastIndex((g) => g.doc.eq(view.state.doc)))
			}
			const text = read(raw)
			const now = view.state.doc.toString()
			const lines = view.state.toText(text)
			const k = given.findLastIndex((g) => g.doc.eq(lines))
			const late = k >= 0 && now !== text && (!given[k].taken || (!o.shared && given[k].at > Date.now() - SAVE_ECHO))
			if (now === text || late) {
				agreed = text
				return take(k)
			}
			const base = agreed.toString()
			const typed = textChange(base, now)
			const theirs = textChange(now, text)
			const pending = base !== now
			const apart = (a: { from: number; to: number }, b: { from: number; to: number }) => a.to < b.from || b.to < a.from
			const holdsTyped = pending && apart(theirs, { from: typed.from, to: typed.from + typed.insert.length })
			agreed = text
			given = []
			if (!o.shared && !holdsTyped && alike(base, text) < 0.5) return view.setState(EditorState.create({ doc: text, extensions: all() }))
			const other = textChange(base, text)
			const merge = pending && !holdsTyped && apart(typed, other)
			const shift = typed.insert.length - (typed.to - typed.from)
			const by = merge && other.from > typed.to ? shift : 0
			view.dispatch({
				changes: merge ? { ...other, from: other.from + by, to: other.to + by } : theirs,
				annotations: [Transaction.remote.of(true), Transaction.addToHistory.of(pending && !holdsTyped && !merge), isolateHistory.of('full')],
			})
			// The app has their version alone: it gets the two together.
			if (merge) hand()
		},
		/** A new language (undefined: Markdown). The same one again changes nothing. */
		setLanguage(next) {
			if (next === language) return
			language = next
			view.dispatch({ effects: languageSlot.reconfigure(languageOf(next)) })
		},
		/** New extensions of the app's own. The same list again changes nothing. */
		setExtensions(next) {
			if (next === own) return
			own = next
			view.dispatch({ effects: ownSlot.reconfigure(next ?? []) })
		},
		destroy: () => view.destroy(),
	}
}
