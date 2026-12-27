/** The options MarkdownSource takes and the handle its `onready` gives. */
import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'

/** One change of the source: what the text before had between `from` and `to` becomes `insert`. */
export type MarkdownSourceEdit = { from: number; to: number; insert: string }

/** What MarkdownSource makes its editor with. */
export type MarkdownSourceOptions = {
	/** The Markdown. */
	value: string
	/** The editor's accessible name ("Post body, Markdown"). */
	label: string
	/** Long lines wrap (default) instead of scrolling sideways. */
	wrap?: boolean
	/** The browser checks the spelling (default on, as a text field does). */
	spellcheck?: boolean
	readOnly?: boolean
	/** Shown while it is empty. */
	placeholder?: string
	/** The whole text after each change. */
	onchange?: (text: string) => void
	/**
	 * What each change changed, without making the whole text: `text()` makes it, as it is by then,
	 * when the app saves. Positions are in the text before the change, lines ending as this editor
	 * writes them (`\r\n` counts as two); several edits come in order and don't touch, so an app that
	 * keeps a copy puts them in from the last to the first. When a new `value` is joined with words not
	 * saved yet, it's what that `value` lacks.
	 */
	onedit?: (edits: MarkdownSourceEdit[], text: () => string) => void
	/**
	 * The language in place of Markdown, to edit a code file: a CodeMirror language (`javascript()`),
	 * or `[]` for plain text. It is colored with the theme's code syntax tokens (`codeHighlight`)
	 * unless it brings its own `syntaxHighlighting`. A new one swaps in place: the text, caret,
	 * scroll and undo stay. Without it: Markdown, in the Markdown colors.
	 */
	language?: Extension
	/**
	 * The app's own CodeMirror extensions, after the editor's (line numbers, a minimap, a linter).
	 * A new list swaps in place: the text, caret, scroll and undo stay.
	 */
	extensions?: Extension
	/**
	 * The text is edited elsewhere too (the same page in another pane): a new value comes in as just
	 * the change it is, so the caret, the selection, the scroll and this editor's undo stay, and undo
	 * here undoes only what was typed here. Off, a new value that is mostly another text replaces
	 * this one and its undo.
	 */
	shared?: boolean
}

/** MarkdownSource's `onready`: the editor once CodeMirror has loaded. */
export type MarkdownSourceHandle = {
	/** The Markdown as it is now. */
	readonly text: string
	/** How many lines it has. */
	readonly lines: number
	focus(): void
	/** Opens the find bar (⌘F in the editor does the same). */
	find(): void
	/** The line (1-based) at a point of the window (client y), and how far down that line the point is (0..1). */
	lineAtY(clientY: number): { line: number; into: number }
	/** A line's top in the window (client y) and its height, wrapped lines included. */
	lineBox(line: number): { top: number; height: number }
	/** Puts the caret on a line (1-based), at a column. */
	select(line: number, column?: number): void
	/** CodeMirror's view, for anything else. */
	readonly view: EditorView
}
