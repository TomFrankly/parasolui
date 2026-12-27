/**
 * The tokens of the formula being edited. One key press asks for the same source's several times
 * (its colors, the call the caret is in, a let name under it), so the last answer is kept.
 */
import type { FormulaToken } from '../types'

import { lexFormula } from '../lexer'

let last: { source: string; tokens: readonly FormulaToken[] } | null = null

/** Throws what lexFormula throws, for a formula that's too long. */
export function tokensOf(source: string): readonly FormulaToken[] {
	if (last?.source !== source) last = { source, tokens: lexFormula(source).tokens }
	return last.tokens
}

/**
 * The tokens before the caret, as if the source ended there: only the one the caret cuts in two is
 * read again.
 */
export function tokensBefore(source: string, caret: number): readonly FormulaToken[] {
	let all: readonly FormulaToken[]
	try {
		all = tokensOf(source)
	} catch {
		return lexFormula(source.slice(0, caret)).tokens
	}
	let count = 0
	while (count < all.length && all[count].type !== 'eof' && all[count].to <= caret) count++
	const at = Math.min(all[count]?.from ?? caret, caret)
	const cut = lexFormula(source.slice(at, caret)).tokens
	return [...all.slice(0, count), ...cut.map((token) => ({ ...token, from: token.from + at, to: token.to + at }))]
}
