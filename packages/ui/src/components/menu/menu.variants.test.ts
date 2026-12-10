import { describe, expect, it } from 'vitest'
import { cn } from '../../utils'
import { menuPartClass, menuScrollClass, menuSplitSurfaceClass, menuSurfaceClass } from './menu.variants'

// Rule 10: a list that scrolls inside a surface with fixed parts carries the side inset itself, so
// the thumb sits at the surface's edge and never inside the rows' padding.
describe('menu classes for a split surface', () => {
	it('moves the side inset from the surface to the scrolling list and the fixed parts', () => {
		expect(menuScrollClass).toContain('overflow-y-auto')
		expect(menuScrollClass).toContain('px-(--parasol-menu-item-inset)')
		expect(menuPartClass).toContain('px-(--parasol-menu-item-inset)')
		const surface = cn(menuSurfaceClass, menuSplitSurfaceClass)
		expect(surface.split(/\s+/).filter((c) => /^p[xlr]?-/.test(c))).toEqual(['px-0'])
	})
})
