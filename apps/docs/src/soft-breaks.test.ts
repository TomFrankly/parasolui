import { describe, expect, it } from 'vitest'
import { softBreaks } from './markdown'

// A props table's Default column: a constant never splits mid-name; an expression wraps at its joints.
describe('softBreaks', () => {
	it('leaves a name whole', () => {
		expect(softBreaks('FIND_LIMIT')).toBe('FIND_LIMIT')
		expect(softBreaks('PAPER_DESK_DEFAULT_COLOR')).toBe('PAPER_DESK_DEFAULT_COLOR')
		expect(softBreaks('...TELEPROMPTER_DEFAULTS')).toBe('...TELEPROMPTER_DEFAULTS')
		expect(softBreaks('0.5')).toBe('0.5')
	})
	it('breaks an expression after its dots, brackets and commas', () => {
		expect(softBreaks('Math.random().toString(36)')).toBe('Math.<wbr>random().<wbr>toString(<wbr>36)')
		expect(softBreaks("['a','b']")).toBe("[<wbr>'a',<wbr>'b']")
	})
	it('escapes the code first', () => {
		expect(softBreaks('a<b> && c')).toBe('a&lt;b&gt; &amp;&amp; c')
	})
})
