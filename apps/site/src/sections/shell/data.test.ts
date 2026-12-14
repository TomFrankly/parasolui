// @vitest-environment node
import { readFileSync } from 'node:fs'
import { PROJECTS, countOf, tasksIn, type ViewId } from './data'

describe('Desktop shell section: counts', () => {
	it('gives each view the number of tasks its list shows', () => {
		const views: ViewId[] = ['inbox', 'mine', ...PROJECTS.map((p) => p.id)]
		for (const v of views) expect(countOf(v), v).toBe(tasksIn(v).length)
	})

	// The sidebar's counts and the list header's come from the one function, so they can't disagree.
	it('reads every count in the section from countOf', () => {
		const src = readFileSync(new URL('./Section.svelte', import.meta.url), 'utf8')
		const counts = [...src.matchAll(/\bcount=\{([^}]*\}?)\}/g)].map((m) => m[1])
		expect(counts.length).toBeGreaterThan(1)
		for (const c of counts) expect(c, c).toMatch(/^(?:String\()?countOf\(/)
	})
})
