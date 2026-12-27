import './index'
import type { FormulaValue } from './types'
import { describe, expect, it, vi } from 'vitest'
import { runFormula } from './evaluator'
import { builtinFormulaRegistry } from './registry'
import { EMPTY, graphemeCount, makeText } from './values'

function ok(source: string, resolve: (key: string) => FormulaValue = () => EMPTY) {
	const result = runFormula(source, {
		registry: builtinFormulaRegistry,
		resolveVariable: resolve,
	})
	expect(result.errors, JSON.stringify(result.errors)).toEqual([])
	return result.value
}

describe('formula text', () => {
	it('counts graphemes, including emoji and combining marks', () => {
		for (const sample of ['😁', '👇🏻', '👩‍💻', '👨‍👩‍👧‍👦', '🇺🇸', 'e\u0301']) {
			expect(ok(`length(${JSON.stringify(sample)})`)).toEqual({
				type: 'number',
				value: 1,
			})
		}
	})

	it('does not split a grapheme with slice, substring, padding, or at', () => {
		expect(ok('slice("👇🏻a", 0, 1)')).toEqual({ type: 'text', value: '👇🏻' })
		expect(ok('substring("👩‍💻a", 0, 1)')).toEqual({ type: 'text', value: '👩‍💻' })
		expect(ok('padStart("👇🏻", 2, ".")')).toEqual({ type: 'text', value: '.👇🏻' })
		expect(ok('at("🇺🇸", 0)')).toEqual({ type: 'text', value: '🇺🇸' })
	})

	it('counts code points when Intl.Segmenter is missing', () => {
		const original = Intl.Segmenter
		vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined })
		try {
			expect(graphemeCount('👇🏻')).toBeGreaterThan(1)
			expect(graphemeCount('👩‍💻')).toBeGreaterThan(1)
			expect(graphemeCount('e\u0301')).toBe(2)
		} finally {
			vi.stubGlobal('Intl', { ...Intl, Segmenter: original })
		}
	})

	it('stops repeated length calls at the text-work budget', () => {
		const big = 'a'.repeat(100_000)
		const calls = Array.from({ length: 25 }, () => 'length({{ref:big}})').join(
			' + ',
		)
		const result = runFormula(calls, {
			registry: builtinFormulaRegistry,
			resolveVariable: () => makeText(big),
		})
		expect(result.errors[0]?.kind).toBe('limit')
		expect(result.errors[0]?.message).toMatch(/too much text/)
	})

	it('cuts, pads and changes case by grapheme, whatever the text is made of', () => {
		const pieces = ['a', 'B', ' ', 'ß', 'Σ', 'é', 'e\u0301', '👩‍💻', '🇺🇸', '\r\n', '\r', 'ф', '中', '각', 'नि', '\ud83d', '\u200d', 'ﾞ', '…']
		let s = 9
		const int = (n: number) => Math.floor(((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x80000000) * n)
		const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
		const split = (text: string) => [...segmenter.segment(text)].map((part) => part.segment)
		for (let i = 0; i < 1500; i++) {
			// Half are of characters that are one grapheme each, which take a shorter way.
			const from = i % 2 ? pieces : pieces.slice(0, 6)
			const text = Array.from({ length: int(9) }, () => from[int(from.length)]).join('')
			const [start, end] = [int(12) - 4, int(12) - 4]
			const glyphs = split(text)
			const at = (source: string) => (ok(source, (key) => ({ type: 'text', value: key === 't' ? text : 'é-' })) as { value: unknown }).value
			expect(at('length({{ref:t}})')).toBe(glyphs.length)
			expect(at(`slice({{ref:t}}, ${start}, ${end})`)).toBe(glyphs.slice(start, end).join(''))
			expect(at('upper({{ref:t}})')).toBe(glyphs.map((glyph) => glyph.toUpperCase()).join(''))
			expect(at('lower({{ref:t}})')).toBe(glyphs.map((glyph) => glyph.toLowerCase()).join(''))
			expect(at('capitalize({{ref:t}})')).toBe(glyphs.map((glyph, k) => (k ? glyph : glyph.toUpperCase())).join(''))
			expect(at('padEnd({{ref:t}}, 7, {{ref:pad}})')).toBe(text + 'é-é-é-é'.slice(0, Math.max(0, 7 - glyphs.length)))
		}
	})
})
