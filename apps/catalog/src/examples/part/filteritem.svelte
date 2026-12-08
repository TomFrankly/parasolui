<!--
  A project's page showing its own tasks. Pick the project above the view.

  Scope: `view.scope` holds "Project is <this one>", so the view only ever shows that project's
  tasks. It isn't one of the reader's rules: the Filter button doesn't count it, Clear leaves it,
  and it's never in the address. `scopeChip` names it in the filter bar, in the app's words.
  Podcast has no tasks yet, so the view offers Add row in place; a row added in any project gets
  that project (one ⌘Z takes the row back).

  Quick filters: `view.quickFilters` pins Status and Due to the filter bar. Pick a value in one
  and the rows narrow; its menu's Clear filter, or Clear, empties it and the chip stays.

  Dates: a date rule's chip opens one list to pick a named day from (Today, Tomorrow, One week
  ago…) or type a date into ("dec 9", "next friday"), with the month under it to pick a day on.
  "is relative to today" is built from This / Past / Next, a count and a unit, and "is between"
  takes a start and an end.
  The rule keeps the name, so "Due is within Next week" is still right tomorrow. Pick Custom date
  and the date field shows (FilterOp.argChoices and argLabel). The last view starts with "Due is
  within Next week": open Filter and change it.

  A group in a group: open Filter. The view starts with "Owner is Ana, or (Owner is Tom and Hours
  < 3)": a group holding a group. A group's own "Add a group" nests one more, three levels in all.

  Below, a list nobody can add to, scoped to a project with no tasks: it says "Nothing here yet."
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field, type FilterItem } from '@parasolui/views/core'
	import { day } from '../../example/kinds/due'
	import { SegmentedControl } from '@parasolui/ui/desktop'

	type Project = 'web' | 'app' | 'podcast'
	const PROJECTS: { value: Project; label: string }[] = [
		{ value: 'web', label: 'Website' },
		{ value: 'app', label: 'App' },
		{ value: 'podcast', label: 'Podcast' },
	]
	const FIELDS: Field[] = [
		{ id: 'task', name: 'Task', type: 'text', primary: true },
		{ id: 'project', name: 'Project', type: 'choice', options: [{ id: 'web', label: 'Website', hue: 'blue' }, { id: 'app', label: 'App', hue: 'purple' }, { id: 'podcast', label: 'Podcast', hue: 'orange' }] },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'todo', label: 'To do', hue: 'gray' }, { id: 'doing', label: 'Doing', hue: 'yellow' }, { id: 'done', label: 'Done', hue: 'green' }] },
		{ id: 'owner', name: 'Owner', type: 'text' },
		{ id: 'due', name: 'Due', type: 'date' },
		{ id: 'hours', name: 'Hours', type: 'number' },
	]

	const TASKS: [string, Project, string, string, number, number][] = [
		['Write the home page', 'web', 'doing', 'Ana', 0, 4],
		['Pick the photos', 'web', 'todo', 'Tom', 1, 2],
		['Pricing table', 'web', 'todo', 'Ana', 3, 5],
		['Fix the footer links', 'web', 'done', 'Tom', -1, 1],
		['Redirect the old pages', 'web', 'todo', 'Jun', 6, 2],
		['Proofread', 'web', 'todo', 'Tom', 0, 6],
		['Sign-in screen', 'app', 'doing', 'Jun', 0, 8],
		['Push notifications', 'app', 'todo', 'Ana', 1, 5],
		['Store screenshots', 'app', 'todo', 'Tom', 4, 2],
		['Crash on rotate', 'app', 'done', 'Jun', -1, 3],
	]
	const rows = () => TASKS.map(([task, project, status, owner, due, hours], i) => ({ id: `t${i + 1}`, values: { task, project, status, owner, due: day(due), hours } }))

	const scopeOf = (p: Project): FilterItem[] => [{ id: 'scope-project', field: 'project', op: 'is', value: p }]
	let project = $state<Project>('web')
	const name = $derived(PROJECTS.find((p) => p.value === project)!.label)

	const source = new MemorySource(FIELDS, rows())
	const view = $state(
		makeView(FIELDS, {
			name: 'Tasks',
			scope: scopeOf('web'),
			quickFilters: [
				{ id: 'quick-status', field: 'status', op: 'is', value: null },
				{ id: 'quick-due', field: 'due', op: 'is', value: null },
			],
			// Owner is Ana, or (Owner is Tom and Hours < 3): a group holding a group.
			filters: [
				{
					id: 'g1',
					match: 'any',
					rules: [
						{ id: 'r1', field: 'owner', op: 'is', value: 'Ana' },
						{
							id: 'g2',
							match: 'all',
							rules: [
								{ id: 'r2', field: 'owner', op: 'is', value: 'Tom' },
								{ id: 'r3', field: 'hours', op: '<', value: 3 },
							],
						},
					],
				},
			],
			fields: FIELDS.map((f) => ({ id: f.id, hidden: f.id === 'project' })),
		}),
	)
	// The page is another project's: so is the view's scope.
	$effect(() => {
		view.scope = scopeOf(project)
	})

	// A finished-work log nobody adds to, scoped to a project with nothing in it.
	const log = new MemorySource(FIELDS, rows())
	log.can.addRow = false
	const logView = $state(makeView(FIELDS, { name: 'Shipped', kind: 'list', scope: scopeOf('podcast'), fields: FIELDS.map((f) => ({ id: f.id, hidden: f.id === 'project' || f.id === 'hours' })) }))

	// Every task due from today to a week from today: the rule keeps "next_week", not the days.
	const soon = new MemorySource(FIELDS, rows())
	const soonView = $state(makeView(FIELDS, { name: 'Due soon', kind: 'list', filters: [{ id: 'soon', field: 'due', op: 'within', value: 'next_week' }], sorts: [{ field: 'due', dir: 'asc' }] }))
</script>

<div class="flex flex-col gap-2">
	<SegmentedControl bind:value={project} label="Project" options={PROJECTS} />
	<div class="border-border h-[26rem] overflow-hidden rounded-lg border" data-testid="example-scoped">
		<ViewHost {source} {view} scopeChip={{ label: `In ${name}`, tooltip: `This view shows the ${name} project’s tasks`, icon: 'lucide:folder' }} paneId="example-filters" />
	</div>

	<h3 class="text-title mt-2 font-medium">Nothing in scope, and no way to add</h3>
	<div class="border-border h-[11rem] overflow-hidden rounded-lg border" data-testid="example-scoped-empty">
		<ViewHost source={log} view={logView} scopeChip={{ label: 'In Podcast' }} paneId="example-filters-log" />
	</div>

	<h3 class="text-title mt-2 font-medium">Due within the next week</h3>
	<div class="border-border h-[16rem] overflow-hidden rounded-lg border" data-testid="example-relative-dates">
		<ViewHost source={soon} view={soonView} paneId="example-filters-soon" />
	</div>
</div>
