/**
 * The Tasks demo's commands, for its action registry beside the view's own (`host.actions()`): go
 * to each list and project, and open a task by its name. Run from the command palette (⌘K, or
 * Search in the sidebar).
 */
import type { Action, Item } from '@parasolui/ui/actions'
import { ACTIVE, SMART, projects, tasks } from './store.svelte'

/** What the commands reach in the app. */
export type TasksApp = {
	current: () => string
	go: (place: string) => void
	open: (task: string) => void
	openPalette: (at: string) => void
	newProject: () => void
}

export function tasksCommands(app: TasksApp): Action[] {
	const name = (id: string) => String(tasks.cell(id, 'name').value ?? '')
	const projectName = (id: string) => String(projects.cell(id, 'name').value ?? '')
	/** Every task, by name, found by its project's name too. */
	const all = (): Item[] =>
		tasks.rows.map((id) => {
			const link = tasks.cell(id, 'project').value
			const project = typeof link === 'string' ? projectName(link.slice(link.indexOf(':') + 1)) : ''
			return { id: `task:${id}`, label: name(id), hint: project, aliases: [project], icon: 'lucide:circle-check', run: () => app.open(id) }
		})
	const go = (place: string, label: string, icon: string): Action => ({ id: `go.${place}`, label: `Go to ${label}`, group: 'Go to', icon, enabled: () => app.current() !== place, run: () => app.go(place) })
	return [
		...SMART.map((s) => go(s.id, s.name, s.icon)),
		go('projects', 'Projects', 'lucide:folders'),
		...projects.rows.filter((p) => ACTIVE.includes(String(projects.cell(p, 'status').value))).map((p) => go(`project:${p}`, projectName(p), 'lucide:folder')),
		{ id: 'project.new', label: 'New project', group: 'Project', icon: 'lucide:folder-plus', aliases: ['add project', 'create project'], run: app.newProject },
		{ id: 'task.find', label: 'Open task…', group: 'Task', icon: 'lucide:search', aliases: ['find', 'search'], page: all, run: () => app.openPalette('task.find') },
	]
}
