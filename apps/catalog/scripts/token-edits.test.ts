import { describe, expect, it } from 'vitest'
// @ts-expect-error a plain .mjs script
import { inline, locate, setOverride, setValue, toDtcg } from './token-edits.mjs'

describe('toDtcg', () => {
	it('turns CSS text into the value the token files hold', () => {
		expect(toDtcg('dimension', '0.5rem')).toEqual({ value: 0.5, unit: 'rem' })
		expect(toDtcg('duration', '120ms')).toEqual({ value: 120, unit: 'ms' })
		expect(toDtcg('number', '0.35')).toBe(0.35)
		expect(toDtcg('cubicBezier', 'cubic-bezier(0.4, 0, 0.2, 1)')).toEqual([0.4, 0, 0.2, 1])
		expect(toDtcg('cubicBezier', 'linear')).toEqual([0, 0, 1, 1])
		expect(toDtcg('fontFamily', "'Space Mono', monospace")).toEqual(['Space Mono', 'monospace'])
		expect(toDtcg('color', '#ff0000')).toBe('#ff0000')
		expect(toDtcg('dimension', '{radius.6}')).toBe('{radius.6}')
	})
	it('refuses what the type cannot hold', () => {
		expect(() => toDtcg('dimension', '1em')).toThrow(/px or rem/)
		expect(() => toDtcg('duration', 'fast')).toThrow()
		expect(() => toDtcg('cubicBezier', 'ease')).toThrow()
		expect(() => toDtcg('color', '')).toThrow(/empty/)
	})
})

describe('setValue', () => {
	const text = '{\n\t"radius": {\n\t\t"$type": "dimension",\n\t\t"sm": { "$value": "{radius.4}", "$description": "a } brace, a \\" quote" },\n\t\t"md": {\n\t\t\t"$value": {\n\t\t\t\t"value": 0.375,\n\t\t\t\t"unit": "rem"\n\t\t\t}\n\t\t}\n\t}\n}\n'
	it('replaces one value and leaves the rest of the file as it was', () => {
		const next = setValue(text, ['radius', 'md', '$value'], { value: 0.5, unit: 'rem' })
		expect(JSON.parse(next).radius.md.$value).toEqual({ value: 0.5, unit: 'rem' })
		// A value spread over lines stays spread, at its indent.
		expect(next).toContain('"$value": {\n\t\t\t\t"value": 0.5,\n\t\t\t\t"unit": "rem"\n\t\t\t}')
		expect(next).toContain('"sm": { "$value": "{radius.4}", "$description": "a } brace, a \\" quote" }')
		expect(setValue(text, ['radius', 'sm', '$value'], '{radius.6}')).toContain('"sm": { "$value": "{radius.6}",')
	})
	it('is null for a path that is not there', () => {
		expect(locate(text, ['radius', 'xl', '$value'])).toBeNull()
		expect(locate(text, ['md', '$value'])).toBeNull()
	})
	it('writes values on one line', () => {
		expect(inline({ value: 1, unit: 'px' })).toBe('{ "value": 1, "unit": "px" }')
		expect(inline([0, 0, 1, 1])).toBe('[0, 0, 1, 1]')
	})
})

describe('setOverride', () => {
	it('adds to, replaces in, or starts a seed\'s overrides', () => {
		const bare = '{\n\t"id": "x",\n\t"colors": { "a": "#000" }\n}\n'
		const one = setOverride(bare, 'text.foreground', '#111111')
		expect(JSON.parse(one).overrides['text.foreground'].value).toBe('#111111')
		const two = setOverride(one, 'ring', '#222222')
		expect(Object.keys(JSON.parse(two).overrides)).toEqual(['ring', 'text.foreground'])
		const again = setOverride(two, 'ring', '#333333')
		expect(JSON.parse(again).overrides.ring.value).toBe('#333333')
		expect(JSON.parse(again).colors).toEqual({ a: '#000' })
	})
})
