import { describe, expect, it } from 'vitest'
import { entryForSection } from './section-entry'

describe('entryForSection', () => {
	const colour = ['token:gray.50', 'token:gray.100']
	it('clears an entry from another section (Sepia, then Color)', () => {
		expect(entryForSection(colour, 'theme:sepia', { pickFirst: true })).toBe('token:gray.50')
		expect(entryForSection(colour, 'theme:sepia', { pickFirst: false })).toBeNull()
	})
	it('keeps an entry that belongs to the section', () => {
		expect(entryForSection(colour, 'token:gray.100', { pickFirst: true })).toBe('token:gray.100')
	})
	it('picks the first entry when none is open, on a desktop', () => {
		expect(entryForSection(colour, null, { pickFirst: true })).toBe('token:gray.50')
	})
	it('shows nothing in an empty section (an empty draft)', () => {
		expect(entryForSection([], 'rule:48', { pickFirst: true })).toBeNull()
	})
})
