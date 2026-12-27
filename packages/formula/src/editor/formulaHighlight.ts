/** Lexer-driven decorations for the formula input. */
import type { FormulaError, FormulaRegistry, FormulaToken } from '../types'

import type { Node as PMNode } from 'prosemirror-model'
import { Plugin } from 'prosemirror-state'
import { Decoration, DecorationSet } from 'prosemirror-view'
import { EMPTY, builtinFormulaRegistry, runFormula } from '..'
import { registryIsFixed } from '../registry'
import { bracketPair } from './indent'
import {
	mapFormulaDoc,
	pmRangesForSource,
	sourceIndexFromPm,
	type FormulaSourceMap,
} from './formulaSerialize'
import { tokensOf } from './tokens'

const KEYWORDS = new Set(['true', 'false', 'and', 'or', 'not'])

function classForToken(
	registry: FormulaRegistry,
	token: FormulaToken,
	tokens: readonly FormulaToken[],
	index: number,
): string | null {
	if (token.type === 'comment') return 'formula-tok-comment'
	if (token.type === 'string') return 'formula-tok-string'
	if (token.type === 'number') return 'formula-tok-number'
	if (token.type === 'op') return 'formula-tok-op'
	if (token.type !== 'ident') return null
	if (KEYWORDS.has(token.value.toLowerCase())) return 'formula-tok-kw'
	for (let i = index + 1; i < tokens.length; i++) {
		const next = tokens[i]
		if (next.type === 'ws' || next.type === 'comment') continue
		if (next.type === 'op' && next.value === '(') {
			if (registry.get(token.value)) return 'formula-tok-fn'
		}
		break
	}
	return null
}

function defaultErrors(source: string, registry: FormulaRegistry): FormulaError[] {
	return runFormula(source, {
		registry,
		resolveVariable: () => EMPTY,
	}).errors
}

function tokenColors(
	mapped: FormulaSourceMap,
	tokens: readonly FormulaToken[],
	registry: FormulaRegistry,
): Decoration[] {
	const colors: Decoration[] = []
	tokens.forEach((token, index) => {
		const cls = classForToken(registry, token, tokens, index)
		if (!cls || token.from === token.to) return
		for (const range of pmRangesForSource(mapped, token.from, token.to)) {
			colors.push(Decoration.inline(range.from, range.to, { class: cls }))
		}
	})
	return colors
}

/** Colours tokens and marks errors. `readErrors` defaults to a run with no field values. */
export function formulaHighlightPlugin(
	readErrors?: (source: string) => FormulaError[],
	registry: FormulaRegistry = builtinFormulaRegistry,
): Plugin {
	/** What was last drawn. A caret move or a preview that says the same draws nothing again. */
	let drawn: {
		doc: PMNode
		colors: Decoration[]
		/** The matched brackets and the errors, spelled out. */
		marks: string
		set: DecorationSet
	} | null = null
	const steady = registryIsFixed(registry)
	return new Plugin({
		props: {
			decorations(state) {
				const { doc } = state
				const mapped = mapFormulaDoc(doc)
				const same = steady && drawn?.doc === doc ? drawn : null
				let tokens: readonly FormulaToken[] = []
				try {
					if (!same) tokens = tokensOf(mapped.source)
				} catch {
					return DecorationSet.empty
				}
				const colors = same?.colors ?? tokenColors(mapped, tokens, registry)
				let errors: FormulaError[] = []
				try {
					errors = readErrors?.(mapped.source) ?? defaultErrors(mapped.source, registry)
				} catch {
					errors = []
				}
				const caret = sourceIndexFromPm(mapped, state.selection.head)
				const pair = bracketPair(mapped.source, caret)
				const marks = JSON.stringify([pair, errors.map((error) => [error.from, error.to, error.message])])
				if (same?.marks === marks) return same.set
				const decorations = [...colors]
				if (pair) {
					for (const index of pair) {
						for (const range of pmRangesForSource(mapped, index, index + 1)) {
							decorations.push(
								Decoration.inline(range.from, range.to, {
									class: 'formula-tok-match',
								}),
							)
						}
					}
				}
				for (const error of errors) {
					if (error.from >= error.to) continue
					for (const range of pmRangesForSource(
						mapped,
						error.from,
						error.to,
					)) {
						decorations.push(
							Decoration.inline(range.from, range.to, {
								class: 'formula-tok-error',
								title: error.message,
							}),
						)
					}
				}
				drawn = { doc, colors, marks, set: DecorationSet.create(doc, decorations) }
				return drawn.set
			},
		},
	})
}
