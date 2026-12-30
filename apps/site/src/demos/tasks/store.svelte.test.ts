import { describe, expect, it } from 'vitest'
import { ACTIVE, PROJECT_VIEWS, addProject, iconOf, nextDue, projects, tasks, today, watchDone } from './store.svelte'

describe('nextDue', () => {
	it('moves a date on by its rule, past today', () => {
		expect(nextDue('2026-03-02', 1, 'week', '2026-03-01')).toBe('2026-03-09')
		expect(nextDue('2026-03-02', 3, 'day', '2026-03-10')).toBe('2026-03-11')
		expect(nextDue('2026-01-31', 1, 'month', '2026-01-01')).toBe('2026-02-28')
		expect(nextDue('2026-01-15', 1, 'month-last', '2026-01-01')).toBe('2026-02-28')
		expect(nextDue('2026-06-01', 1, 'year', '2026-01-01')).toBe('2027-06-01')
	})
})

describe('the Tasks demo', () => {
	const row = (name: string) => tasks.rows.find((r) => tasks.cell(r, 'name').value === name)!

	it('brings a repeating task back on its next date when it is checked Done', async () => {
		const repeats: string[] = []
		const stop = watchDone((_, r) => repeats.push(...r.map((x) => x.name)))
		const id = row('Water the plants')
		tasks.write([{ row: id, field: 'status', value: 'done' }])
		await Promise.resolve()
		expect(tasks.cell(id, 'status').value).toBe('todo')
		expect(String(tasks.cell(id, 'due').value) > today()).toBe(true)
		expect(repeats).toEqual(['Water the plants'])
		stop()
	})

	it('dates a task that does not repeat when it is done, and works out its project from its tasks', async () => {
		let finished = 0
		const stop = watchDone((n) => (finished += n))
		const before = projects.cell('kitchen', 'progress').value as number
		const id = row('Book the electrician')
		tasks.write([{ row: id, field: 'status', value: 'done' }])
		await Promise.resolve()
		expect(tasks.cell(id, 'completed').value).toBe(today())
		expect(finished).toBe(1)
		expect(projects.cell('kitchen', 'progress').value).toBeGreaterThan(before)
		expect(projects.cell('kitchen', 'tasks').value).toContain(`task:${id}`)
		// One Undo takes back the Done and its date.
		tasks.undo()
		expect([tasks.cell(id, 'status').value, tasks.cell(id, 'completed').value]).toEqual(['todo', null])
		stop()
	})

	it('adds a project the sidebar lists, in one undo step', () => {
		const before = projects.rows.length
		const id = addProject('Garden plan')
		expect(projects.cell(id, 'name').value).toBe('Garden plan')
		expect(ACTIVE).toContain(projects.cell(id, 'status').value)
		expect(iconOf(id)).toMatchObject({ type: 'icon', name: 'lucide:folder' })
		projects.undo()
		expect(projects.rows).toHaveLength(before)
	})
})

it('the project tables give Target deadline the room its name needs', () => {
	for (const v of PROJECT_VIEWS.filter((v) => v.kind !== 'board')) expect(v.fields.find((f) => f.id === 'deadline')?.width).toBeGreaterThanOrEqual(160)
})
