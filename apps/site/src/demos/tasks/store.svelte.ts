/**
 * The Tasks demo's data: two linked collections, Tasks and Projects, each a MemorySource, and the
 * saved views the sidebar lists. The tasks and projects are kept in this browser (persistSource),
 * so edits come back on a reload; Settings › General › Reset data puts back the seed.
 *
 * A link is `<kind>:<row id>` (`project:kitchen`, `task:t12`): a task's Project and Parent task
 * hold one, and one resolver (`linkResolver`) names them, opens them and lets them be picked.
 *
 * Three things here are the demo's own stand-ins for kit features still to come, each marked
 * where it is: Assignee is a choice of names (it becomes the kit's person property), a repeating
 * task is two plain properties moved on by `nextDue` when it's checked Done (it becomes the kit's
 * repeat rule), and a project's Tasks, Progress and Summary are worked out by `ProjectSource`
 * (they become rollups set up from the + column menu).
 */
import type { Hue } from '@parasolui/tokens/hues'
import type { IconValue } from '@parasolui/ui/icon-value'
import { MemorySource, persistSource, type MemoryRow, type SavedSource } from '@parasolui/views'
import { groupBy, makeView, refKind, runQuery, setWidth, type CellData, type Field, type FilterItem, type RefResolver, type Value, type ViewConfig } from '@parasolui/views/core'
import { createToaster } from '@parasolui/ui/toast'
import { sayUnsaved } from '../shared/save-error'
import { ME, PEOPLE, PROJECTS, TASKS, type SeedProject, type Unit } from './seed'

export { ME, PEOPLE }

// Days, as the views store a date with no time: the local day, `YYYY-MM-DD`.
const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const fromDay = (day: string) => {
	const [y, m, d] = day.split('-').map(Number)
	return new Date(y, m - 1, d)
}
/** Today, and a day `n` days from it. */
export const today = () => dayKey(new Date())
export const inDays = (n: number) => {
	const d = new Date()
	d.setDate(d.getDate() + n)
	return dayKey(d)
}

// #region repeat
/**
 * A repeating task's next due date, once it's done: its due date moved on by the rule until it's
 * after today, so a daily task finished late isn't due again in the past. The demo's own stand-in
 * for the kit's repeat rule; an app on a server would run the same step there.
 */
export function nextDue(due: string, every: number, unit: Unit, now = today()): string {
	const n = Math.max(1, Math.floor(every))
	const step = (day: string): string => {
		const d = fromDay(day)
		if (unit === 'day') d.setDate(d.getDate() + n)
		else if (unit === 'week') d.setDate(d.getDate() + 7 * n)
		else if (unit === 'year') d.setFullYear(d.getFullYear() + n)
		else {
			// A month on: the same day, or the month's last when it's shorter (Jan 31 → Feb 28).
			const first = new Date(d.getFullYear(), d.getMonth() + n, 1)
			const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
			first.setDate(unit === 'month-last' ? last : Math.min(d.getDate(), last))
			return dayKey(first)
		}
		return dayKey(d)
	}
	let next = step(due)
	while (next <= now) next = step(next)
	return next
}
// #endregion

export const UNITS: { id: Unit; label: string }[] = [
	{ id: 'day', label: 'Days' },
	{ id: 'week', label: 'Weeks' },
	{ id: 'month', label: 'Months' },
	{ id: 'month-last', label: 'Months, on the last day' },
	{ id: 'year', label: 'Years' },
]

const people = PEOPLE.map((p) => ({ id: p.id, label: p.name, hue: 'gray' as const }))

export const TASK_FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{
		id: 'status',
		name: 'Status',
		type: 'choice',
		defaultOption: 'todo',
		options: [
			{ id: 'todo', label: 'To Do', hue: 'gray', group: 'open' },
			{ id: 'doing', label: 'Doing', hue: 'blue', group: 'started' },
			{ id: 'done', label: 'Done', hue: 'green', group: 'finished' },
		],
		// Notion's status groups, each saying what it counts as, so the lists draw Status as a checkbox.
		optionGroups: [
			{ id: 'open', label: 'To-do', hue: 'gray', counts: 'unchecked' },
			{ id: 'started', label: 'In progress', hue: 'blue', counts: 'between' },
			{ id: 'finished', label: 'Complete', hue: 'green', counts: 'checked' },
		],
	},
	{ id: 'due', name: 'Due', type: 'date', dateFormat: 'relative', highlightOverdue: true, icon: 'lucide:calendar' },
	{
		id: 'priority',
		name: 'Priority',
		type: 'choice',
		icon: 'lucide:flag',
		options: [
			{ id: 'high', label: 'High', hue: 'red' },
			{ id: 'medium', label: 'Medium', hue: 'amber' },
			{ id: 'low', label: 'Low', hue: 'gray' },
		],
	},
	{ id: 'project', name: 'Project', type: 'ref', refKinds: ['project'], icon: 'lucide:folder' },
	// Stand-in: becomes the kit's person property.
	{ id: 'assignee', name: 'Assignee', type: 'choice', options: people },
	{
		id: 'labels',
		name: 'Labels',
		type: 'multi',
		icon: 'lucide:tag',
		options: [
			{ id: 'Deep work', label: 'Deep work', hue: 'violet' },
			{ id: 'Quick', label: 'Quick', hue: 'teal' },
			{ id: 'Computer', label: 'Computer', hue: 'sky' },
			{ id: 'Phone', label: 'Phone', hue: 'pink' },
			{ id: 'Errand', label: 'Errand', hue: 'orange' },
		],
	},
	{ id: 'notes', name: 'Notes', type: 'text', icon: 'lucide:align-left' },
	{ id: 'myDay', name: 'My Day', type: 'checkbox', icon: 'lucide:sun', description: 'Shows the task in Today, whatever its due date' },
	{
		id: 'smartList',
		name: 'List',
		type: 'choice',
		description: 'Do Next: no date, do it soon. Delegated: waiting on someone. Someday: not now.',
		options: [
			{ id: 'next', label: 'Do Next', hue: 'blue' },
			{ id: 'delegated', label: 'Delegated', hue: 'purple' },
			{ id: 'someday', label: 'Someday', hue: 'brown' },
		],
	},
	// Stand-in: these two become the kit's repeat rule on Due.
	{ id: 'repeatEvery', name: 'Repeat every', type: 'number', description: 'Checking a repeating task Done moves its due date on and sets it back to To Do' },
	{ id: 'repeatUnit', name: 'Repeat unit', type: 'choice', options: UNITS.map((u) => ({ id: u.id, label: u.label, hue: 'gray' as const })) },
	{ id: 'parent', name: 'Parent task', type: 'ref', refKinds: ['task'] },
	{ id: 'completed', name: 'Completed', type: 'date', readOnly: true, note: 'Set when the task is checked Done' },
]

const taskId = new Map<string, string>()
TASKS.forEach((t, i) => taskId.set(t.name, `t${i + 1}`))

const taskRows: MemoryRow[] = TASKS.map((t, i) => ({
	id: `t${i + 1}`,
	values: {
		name: t.name,
		status: t.status ?? 'todo',
		due: t.due == null ? null : inDays(t.due),
		priority: t.priority ?? null,
		project: t.project ? `project:${t.project}` : null,
		assignee: t.assignee ?? null,
		labels: t.labels ?? [],
		myDay: !!t.myDay,
		smartList: t.smartList ?? null,
		repeatEvery: t.repeat?.[0] ?? null,
		repeatUnit: t.repeat?.[1] ?? null,
		parent: t.parent ? `task:${taskId.get(t.parent)}` : null,
		completed: t.doneAgo == null ? null : inDays(-t.doneAgo),
		notes: t.notes ?? null,
	},
}))

export const tasks = new MemorySource(TASK_FIELDS, taskRows)
/** Where the demo's rows are kept in this browser. */
const DATA_KEY = 'parasolui-site:tasks-data'
/**
 * Data saved before version 2 has Alex Rivera as the person using the demo; before version 3, Due
 * doesn't mark overdue tasks and the projects have no icons.
 */
const KEPT = {
	version: 3,
	migrate: (saved: unknown, from: number) => {
		const text = JSON.stringify(saved)
		const kept = JSON.parse(from < 2 ? text.replaceAll('"alex"', JSON.stringify(ME)).replaceAll('"Alex Rivera"', JSON.stringify(PEOPLE[0].name)) : text) as SavedSource
		const due = kept.fields?.find((f) => f.id === 'due')
		if (due) due.highlightOverdue = true
		// (Tasks have none of these ids.)
		for (const r of kept.rows ?? []) {
			const p = PROJECTS.find((x) => x.id === r.id)
			if (p) r.values.icon ??= seedIcon(p)
		}
		return kept
	},
}
/** The demo's toasts; App.svelte draws them. */
export const toaster = createToaster()
/** A source as the demo ships it, for Reset data. */
const shipped = (source: MemorySource) => ({ rows: $state.snapshot(source.data) as MemoryRow[], fields: $state.snapshot(source.fields) as Field[], bodies: $state.snapshot(source.bodies) })
const taskSeed = shipped(tasks)
const keptTasks = persistSource(tasks, { ...KEPT, key: `${DATA_KEY}:tasks`, onError: sayUnsaved(toaster) })

// #region projects
const PROJECT_STATUS = [
	{ id: 'planned', label: 'Planned', hue: 'gray' },
	{ id: 'on-hold', label: 'On Hold', hue: 'amber' },
	{ id: 'doing', label: 'Doing', hue: 'blue' },
	{ id: 'ongoing', label: 'Ongoing', hue: 'purple' },
	{ id: 'done', label: 'Done', hue: 'green' },
] as const
/** The statuses a project is worked on in: the sidebar lists these projects. */
export const ACTIVE = ['doing', 'ongoing']

export const PROJECT_FIELDS: Field[] = [
	{ id: 'name', name: 'Name', type: 'text', primary: true },
	{ id: 'status', name: 'Status', type: 'choice', defaultOption: 'planned', options: PROJECT_STATUS.map((s) => ({ ...s })) },
	{ id: 'icon', name: 'Icon', type: 'text', pageIcon: true },
	{ id: 'deadline', name: 'Target deadline', type: 'date' },
	{ id: 'owner', name: 'Owner', type: 'choice', options: people },
	// Stand-ins: these three become rollups over the Tasks relation.
	{ id: 'tasks', name: 'Tasks', type: 'ref', refKinds: ['task'], many: true, readOnly: true, computed: 'The tasks whose Project is this one' },
	{ id: 'progress', name: 'Progress', type: 'number', unit: '%', decimals: 0, readOnly: true, computed: 'The share of its tasks that are Done' },
	{ id: 'summary', name: 'Summary', type: 'text', readOnly: true, computed: 'How many of its tasks are still to do, and how many of those are overdue' },
]
const CALCULATED = new Set(['tasks', 'progress', 'summary'])

const seedIcon = (p: SeedProject): IconValue => ({ type: 'icon', name: p.icon, color: p.hue })
/** The icon of a project that has none: a folder, its color picked from the project's id so it stays the same. */
const NEW_HUES: Hue[] = ['pink', 'teal', 'amber', 'sky', 'violet', 'rose']
const defaultIcon = (id: string): IconValue => ({ type: 'icon', name: 'lucide:folder', color: NEW_HUES[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % NEW_HUES.length] })

/**
 * What a project's calculated properties are, from its tasks as they are now. A sub-task is part of
 * its parent, so Progress and Summary leave it out, as the counts in the sidebar do.
 */
function calculate(project: string): Record<string, Value> {
	const link = `project:${project}`
	const mine = tasks.rows.filter((t) => tasks.cell(t, 'project').value === link)
	const top = mine.filter((t) => !tasks.cell(t, 'parent').value)
	const done = top.filter((t) => tasks.cell(t, 'status').value === 'done').length
	const now = today()
	const open = top.length - done
	const overdue = top.filter((t) => tasks.cell(t, 'status').value !== 'done' && String(tasks.cell(t, 'due').value ?? '9') < now).length
	return {
		tasks: mine.map((t) => `task:${t}`),
		progress: top.length ? Math.round((done / top.length) * 100) : null,
		summary: !top.length ? 'No tasks yet' : !open ? 'All tasks done' : `${open} to do${overdue ? `, ${overdue} overdue` : ''}`,
	}
}

/**
 * The projects, with Tasks, Progress and Summary read from the tasks each time they're drawn
 * rather than stored, so checking a task Done moves its project's progress at once and neither
 * collection's undo steps change. The demo's stand-in for rollups.
 */
class ProjectSource extends MemorySource {
	#cache = $derived.by(() => new Map(this.rows.map((r) => [r, calculate(r)])))
	override cell(row: string, field: string): CellData {
		if (field === 'icon') {
			const own = super.cell(row, field)
			return own.value ? own : { ...own, value: defaultIcon(row) }
		}
		if (!CALCULATED.has(field)) return super.cell(row, field)
		return { value: this.#cache.get(row)?.[field] ?? null, origin: 'typed' }
	}
	override column(field: string): readonly Value[] {
		if (!CALCULATED.has(field)) return super.column(field)
		return this.rows.map((r) => this.#cache.get(r)?.[field] ?? null)
	}
}

export const projects = new ProjectSource(
	PROJECT_FIELDS,
	PROJECTS.map((p) => ({ id: p.id, values: { name: p.name, icon: seedIcon(p), status: p.status, deadline: p.deadline == null ? null : inDays(p.deadline), owner: p.owner } })),
)
// #region persist
const projectSeed = shipped(projects)
const keptProjects = persistSource(projects, { ...KEPT, key: `${DATA_KEY}:projects`, onError: sayUnsaved(toaster) })

/** Settings › General › Reset data: the tasks and projects back to the ones the demo ships with. */
export function resetData() {
	for (const [kept, seed] of [
		[keptTasks, taskSeed],
		[keptProjects, projectSeed],
	] as const) {
		kept.source.load(structuredClone(seed.rows), structuredClone(seed.fields))
		kept.source.bodies = structuredClone(seed.bodies)
		kept.save()
	}
}
// #endregion
/** A project's icon, as the sidebar and its page show it: its own, or a folder. */
export const iconOf = (id: string) => projects.cell(id, 'icon').value as IconValue
/** Adds a project, under way so the sidebar lists it, and returns its id. */
export function addProject(name: string): string {
	let id = ''
	projects.transact('New project', () => {
		id = projects.addRow()
		projects.write([{ row: id, field: 'name', value: name }, { row: id, field: 'status', value: 'doing' }])
	})
	return id
}
// #endregion

// #region done
/**
 * When a task is checked Done: a repeating one moves on to its next due date and goes back to To
 * Do, and the others get their Completed date. `onDone` then says how many were completed, and which
 * repeat and when. This is the app deciding when the next occurrence is made, which the kit leaves to
 * it; here it's the moment of Done.
 */
export function watchDone(onDone?: (completed: number, repeats: { name: string; due: string }[]) => void): () => void {
	/** The step below is this function's own, part of the one it follows. */
	let own = false
	return tasks.subscribe((change) => {
		if (own || change.step) return
		const done = (change.changes ?? []).filter((c) => c.kind === 'update' && c.fields.includes('status')).map((c) => c.row)
		if (!done.length) return
		// Right after the step that checked it, and part of it (followUp): one Undo takes back the Done and the date together.
		queueMicrotask(() => {
			let completed = 0
			const repeats: { name: string; due: string }[] = []
			own = true
			tasks.followUp(() => {
				for (const row of done) {
					const v = (f: string) => tasks.cell(row, f).value
					if (v('status') === 'done') {
						const every = Number(v('repeatEvery'))
						const due = v('due')
						if (every > 0 && typeof due === 'string') {
							const next = nextDue(due.slice(0, 10), every, (v('repeatUnit') as Unit) ?? 'day')
							tasks.write([{ row, field: 'due', value: next }, { row, field: 'status', value: 'todo' }, { row, field: 'myDay', value: false }], 'Repeat task')
							repeats.push({ name: String(v('name') ?? ''), due: next })
						} else {
							completed++
							if (!v('completed')) tasks.write([{ row, field: 'completed', value: today() }], 'Complete task')
						}
					} else if (v('completed')) tasks.write([{ row, field: 'completed', value: null }], 'Reopen task')
				}
			})
			own = false
			if (completed || repeats.length) onDone?.(completed, repeats)
		})
	})
}
// #endregion

// #region views
const notDone: FilterItem = { id: 'open', field: 'status', op: 'is-not', value: ['done'] }
const awake: FilterItem = { id: 'awake', field: 'snooze', op: 'empty' }

/** A view showing these properties in this order, the rest hidden. A task opens in a center peek. */
function view(fields: Field[], show: string[], patch: Partial<ViewConfig>): ViewConfig {
	const v = makeView(fields, { ...(fields === TASK_FIELDS && { openIn: 'center' as const }), ...patch })
	v.fields = [...show.map((id) => ({ id, hidden: false })), ...fields.filter((f) => !show.includes(f.id)).map((f) => ({ id: f.id, hidden: true }))]
	return v
}
function grouped(fields: Field[], by: string, show: string[], patch: Partial<ViewConfig>): ViewConfig {
	const v = view(fields, show, patch)
	groupBy(v, fields.find((f) => f.id === by) ?? null)
	return v
}
const byDue = [{ field: 'due', dir: 'asc' as const }]
const subtasks = { field: 'parent' }
/** Cards and Board show a project's own tasks; their sub-tasks are on each task's page. */
const parentsOnly = { field: 'parent', display: 'hidden' as const, onCards: 'hidden' as const }
/**
 * A task's empty Due, Priority, Project and Labels show as a faint placeholder in its row, a click on
 * which sets it; its Status is the box at the row's start (Option-click or a long press for Doing).
 */
const placeholders = { empty: 'icon-name' as const, check: 'status' }
/** Every list is a centered column; under its title (App.svelte's `heading`). */
const column = { ...placeholders, column: true }

/** The smart lists at the top of the sidebar: one list view each, over every project. */
export type SmartList = { id: string; name: string; icon: string; hue: Hue; view: ViewConfig }
export const SMART: SmartList[] = $state([
	{
		id: 'inbox',
		name: 'Inbox',
		icon: 'lucide:inbox',
		hue: 'blue',
		// Caught, not sorted yet: no project, no list, no date.
		view: view(TASK_FIELDS, ['name', 'priority', 'labels'], {
			id: 'inbox',
			name: 'Inbox',
			kind: 'list',
			list: column,
			scope: [notDone, { id: 'loose', field: 'project', op: 'empty' }, { id: 'unlisted', field: 'smartList', op: 'empty' }, { id: 'undated', field: 'due', op: 'empty' }],
		}),
	},
	{
		id: 'today',
		name: 'Today',
		icon: 'lucide:sun',
		hue: 'amber',
		// Due today or before, or picked for today with My Day.
		view: view(TASK_FIELDS, ['name', 'due', 'project', 'priority', 'status'], {
			id: 'today',
			name: 'Today',
			kind: 'list',
			list: column,
			sorts: byDue,
			scope: [notDone, awake, { id: 'when', match: 'any', rules: [{ id: 'due', field: 'due', op: 'on-or-before', value: 'today' }, { id: 'myday', field: 'myDay', op: 'checked' }] }],
		}),
	},
	{
		id: 'upcoming',
		name: 'Upcoming',
		icon: 'lucide:calendar-days',
		hue: 'rose',
		view: view(TASK_FIELDS, ['name', 'due', 'project', 'priority'], {
			id: 'upcoming',
			name: 'Upcoming',
			kind: 'list',
			list: column,
			sorts: byDue,
			scope: [notDone, { id: 'soon', field: 'due', op: 'after', value: 'today' }],
		}),
	},
])

/** A project's own views of its tasks, listed at the top of its settings. */
export function projectViews(project: string): ViewConfig[] {
	const scope: FilterItem[] = [{ id: 'project', field: 'project', op: 'is', value: [`project:${project}`] }]
	// Cards, three lines at most, as Todoist lists tasks: the title, which may take two, its notes in
	// the room left, then its date and labels. A task with no notes or labels takes a shorter row.
	const cards = view(TASK_FIELDS, ['name', 'due', 'labels'], {
		id: `${project}-cards`,
		name: 'Cards',
		icon: 'lucide:gallery-vertical',
		kind: 'list',
		list: { lines: 3, preview: 'notes', titleLines: 2, hideEmptyLines: true, check: 'status', column: true },
		scope: [...scope, notDone],
		sorts: byDue,
		subitems: parentsOnly,
	})
	const board = grouped(TASK_FIELDS, 'status', ['name', 'due', 'priority', 'assignee'], { id: `${project}-board`, name: 'Board', kind: 'board', scope, sorts: byDue, subitems: parentsOnly })
	const list = view(TASK_FIELDS, ['name', 'due', 'priority', 'labels', 'status'], { id: `${project}-list`, name: 'To do', icon: 'lucide:list-checks', kind: 'list', list: column, scope: [...scope, notDone], sorts: byDue, subitems: subtasks })
	const calendar = view(TASK_FIELDS, ['name', 'priority'], { id: `${project}-calendar`, name: 'Calendar', kind: 'calendar', scope, calendar: { field: 'due' } })
	const table = view(TASK_FIELDS, ['name', 'status', 'due', 'priority', 'assignee', 'labels', 'repeatEvery', 'repeatUnit', 'completed'], { id: `${project}-table`, name: 'All tasks', kind: 'table', scope, sorts: byDue, subitems: subtasks, summaries: {} })
	return [list, cards, board, calendar, table]
}

/** A table of the projects: Target deadline is wide enough for its name. */
function projectTable(show: string[], patch: Partial<ViewConfig>): ViewConfig {
	const v = view(PROJECT_FIELDS, show, { ...patch, kind: 'table' })
	setWidth(v, 'deadline', 160)
	return v
}
/** The canonical list of projects: every project, its status and its progress. */
export const PROJECT_VIEWS: ViewConfig[] = $state([
	projectTable(['name', 'status', 'progress', 'summary', 'deadline', 'owner'], {
		id: 'projects-active',
		name: 'Active',
		scope: [{ id: 'active', field: 'status', op: 'is', value: ACTIVE }],
	}),
	grouped(PROJECT_FIELDS, 'status', ['name', 'progress', 'summary', 'deadline'], { id: 'projects-board', name: 'By status', kind: 'board' }),
	projectTable(['name', 'status', 'progress', 'summary', 'deadline', 'owner', 'tasks'], { id: 'projects-all', name: 'All projects' }),
])

/** How many rows a view lists. Nested sub-tasks count as part of their parent; elsewhere each is a row of its own. */
export const countOf = (source: MemorySource, v: ViewConfig) => runQuery(source, v).rows.length
/** How many a list in the sidebar has: what its view lists, whatever is typed in its search. */
export const sidebarCount = (v: ViewConfig) => countOf(tasks, { ...v, search: '' })
// #endregion

// #region links
const rowOf = (id: string) => id.slice(id.indexOf(':') + 1)
const nameIn = (source: MemorySource, row: string) => {
	const v = source.rows.includes(row) ? source.cell(row, 'name').value : null
	return v == null ? null : String(v)
}

/** Names a task's Project and Parent task, and a project's Tasks; `open` goes to them. */
export function linkResolver(open: (id: string) => void): RefResolver {
	const sourceOf = (kind: string) => (kind === 'project' ? projects : kind === 'task' ? tasks : null)
	return {
		resolve(id) {
			const kind = refKind(id)
			const s = sourceOf(kind)
			const name = s ? nameIn(s, rowOf(id)) : null
			return name == null ? null : { name, kind }
		},
		open,
		search(query, kinds) {
			const q = query.trim().toLowerCase()
			return (['project', 'task'] as const)
				.filter((k) => !kinds?.length || kinds.includes(k))
				.flatMap((kind) => sourceOf(kind)!.rows.map((row) => ({ id: `${kind}:${row}`, name: nameIn(sourceOf(kind)!, row) ?? '', kind })))
				.filter((hit) => hit.name.toLowerCase().includes(q))
		},
		groupList: (kinds) => (!kinds?.length || kinds.includes('project') ? projects.rows.map((r) => `project:${r}`) : []),
		kindInfo: (kind) => (kind === 'project' ? { label: 'Project', icon: 'lucide:folder' } : kind === 'task' ? { label: 'Task', icon: 'lucide:circle-check' } : null),
	}
}
// #endregion
