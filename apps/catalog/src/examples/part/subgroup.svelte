<!--
  A board of tasks grouped by Status, with `view.subgroup = { field: 'team', collapsed: [] }`: the
  board is split into a row per team (Notion's "Sub-group"). The column heads show once, above.

  Drag a card to another team's column: it takes both values, the column's Status and the row's
  Team, in one undo step (⌘Z). New at the foot of a team's column adds a card with both.

  Press a team's heading to fold it. Folded sub-groups are saved with the view
  (`view.subgroup.collapsed`), as folded columns are.

  The view has `loadLimit: 3`: Design's To do column holds five cards, so it shows three and its own
  Load more. Counts are of every card: the column heads over all teams, each heading over its team.

  Arrow keys are the board's: ← → move across a team's columns, ↓ ↑ down a column and on into the
  next team's.

  The sub-group has its own rule, as the group does. The second board has
  `subgroup: { field: 'team', hideEmpty: true, noValue: 'first' }`: Sales has no cards so it isn't
  drawn, and the cards with no team come first.

  Board only: a table, list or gallery with the setting shows what it shows without it.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'

	const FIELDS: Field[] = [
		{ id: 'task', name: 'Task', type: 'text', primary: true },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'todo', label: 'To do', hue: 'gray' }, { id: 'doing', label: 'Doing', hue: 'yellow' }, { id: 'done', label: 'Done', hue: 'green' }] },
		{ id: 'team', name: 'Team', type: 'choice', options: [{ id: 'design', label: 'Design', hue: 'purple' }, { id: 'build', label: 'Build', hue: 'blue' }, { id: 'sales', label: 'Sales', hue: 'orange' }] },
		{ id: 'hours', name: 'Hours', type: 'number' },
	]
	const TASKS: [string, string, string | null, number][] = [
		['Draw the logo', 'todo', 'design', 6],
		['Pick the photos', 'todo', 'design', 2],
		['Choose the type', 'todo', 'design', 3],
		['Pricing table', 'todo', 'design', 5],
		['Empty states', 'todo', 'design', 2],
		['Home page layout', 'doing', 'design', 4],
		['Color tokens', 'done', 'design', 3],
		['Sign in', 'todo', 'build', 8],
		['Search', 'doing', 'build', 5],
		['Exports', 'doing', 'build', 3],
		['Backups', 'done', 'build', 2],
		['Book the venue', 'todo', null, 1],
		['Order the cake', 'done', null, 1],
	]
	const rows = () => TASKS.map(([task, status, team, hours], i) => ({ id: `t${i + 1}`, values: { task, status, team, hours } }))
	const group = () => ({ field: 'status', collapsed: [] as string[] })

	const source = new MemorySource(FIELDS, rows())
	const view = $state(makeView(FIELDS, { name: 'By team', kind: 'board', loadLimit: 3, group: group(), subgroup: { field: 'team', collapsed: [] } }))
	const tidy = $state(makeView(FIELDS, { name: 'No team first', kind: 'board', group: group(), subgroup: { field: 'team', collapsed: [], hideEmpty: true, noValue: 'first' } }))
</script>

<div class="flex flex-col gap-2">
	<div class="border-border h-[36rem] overflow-hidden rounded-lg border" data-testid="example-subgroup">
		<ViewHost {source} {view} paneId="example-subgroup" />
	</div>

	<h3 class="text-title mt-2 font-medium">Its own rule: empty sub-groups hidden, "No Team" first</h3>
	<div class="border-border h-[30rem] overflow-hidden rounded-lg border" data-testid="example-subgroup-rule">
		<ViewHost {source} view={tidy} paneId="example-subgroup-rule" />
	</div>
</div>
