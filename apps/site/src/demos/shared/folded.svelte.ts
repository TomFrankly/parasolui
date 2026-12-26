/**
 * Which of a demo's sidebar sections are folded away, kept in this browser under
 * `parasolui-site:<demo>-folded`, so a section folded yesterday is folded today.
 *
 *   const sections = new FoldedSections('tasks')
 *   <SidebarSection label="Projects" bind:open={() => sections.open('projects'), (v) => sections.set('projects', v)}>
 */
import { persisted } from '@parasolui/ui/persisted'

export class FoldedSections {
	#folded: { current: string[] }
	constructor(demo: string) {
		this.#folded = persisted<string[]>(`parasolui-site:${demo}-folded`, [], { valid: (v) => Array.isArray(v) })
	}
	open(id: string): boolean {
		return !this.#folded.current.includes(id)
	}
	set(id: string, open: boolean) {
		const others = this.#folded.current.filter((x) => x !== id)
		this.#folded.current = open ? others : [...others, id]
	}
}
