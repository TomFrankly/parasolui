<!--
  A launch plan whose tasks have sub-items. Each row's Parent property holds its parent row's id;
  `view.subitems = { field: 'parent' }` nests the rows by it.

  Nested: press the arrow before "Website" to show its sub-items, and again to hide them. The arrow
  is a button: Tab reaches it, Enter or Space presses it, and the row's menu (right-click, or ⌘/ on
  the selected row) has Show sub-items too. Which parents are open isn't saved with the view.

  A filter: search for "logo". "Brand" doesn't match, so it shows greyed above "Draw the logo",
  which does. Search for "ana": "Website" matches and so do two of its three sub-items, so its
  arrow says "Show 2 of 3 sub-items". The Sum under Hours adds every row the view holds, shown or
  not.

  Show sub-items as: Notion's three choices. Flattened puts every row at the top level; Hidden
  leaves sub-items out.

  Grouped (the second view): a sub-item sits under its parent, in the parent's group. "Write the
  home page" is Done, but it shows under "Website" in Doing, and each heading counts what its group
  holds, open or not.

  A board (the third view) shows each sub-item as its own card unless the view says
  `onCards: 'nested'`, as here: a parent's card has a count; press it to show its sub-items as cards.
-->
<script lang="ts">
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, type Field, type SubitemDisplay } from '@parasolui/views/core'
	import { SegmentedControl } from '@parasolui/ui/desktop'

	const FIELDS: Field[] = [
		{ id: 'task', name: 'Task', type: 'text', primary: true },
		{ id: 'parent', name: 'Parent', type: 'text' },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'todo', label: 'To do', hue: 'gray' }, { id: 'doing', label: 'Doing', hue: 'yellow' }, { id: 'done', label: 'Done', hue: 'green' }] },
		{ id: 'owner', name: 'Owner', type: 'text' },
		{ id: 'hours', name: 'Hours', type: 'number' },
	]
	const TASKS: [string, string, string, string, string, number][] = [
		['web', '', 'Website', 'doing', 'Ana', 2],
		['web-1', 'web', 'Write the home page', 'done', 'Ana', 4],
		['web-2', 'web', 'Pick the photos', 'doing', 'Tom', 2],
		['web-3', 'web', 'Pricing table', 'todo', 'Ana', 5],
		['brand', '', 'Brand', 'todo', 'Jun', 1],
		['brand-1', 'brand', 'Draw the logo', 'doing', 'Jun', 6],
		['brand-1a', 'brand-1', 'Pick the logo colors', 'todo', 'Jun', 1],
		['brand-2', 'brand', 'Choose the type', 'todo', 'Tom', 3],
		['launch', '', 'Launch day', 'todo', 'Ana', 3],
		['press', '', 'Press list', 'done', 'Tom', 2],
	]
	const rows = () => TASKS.map(([id, parent, task, status, owner, hours]) => ({ id, values: { task, parent, status, owner, hours } }))
	const shown = FIELDS.map((f) => ({ id: f.id, hidden: f.id === 'parent' }))

	const DISPLAYS: { value: SubitemDisplay; label: string }[] = [
		{ value: 'nested', label: 'Nested' },
		{ value: 'flattened', label: 'Flattened' },
		{ value: 'hidden', label: 'Hidden' },
	]
	let display = $state<SubitemDisplay>('nested')

	const source = new MemorySource(FIELDS, rows())
	const view = $state(makeView(FIELDS, { name: 'Plan', subitems: { field: 'parent' }, summaries: { hours: 'sum' }, fields: shown }))
	$effect(() => {
		view.subitems = { field: 'parent', display }
	})
	const grouped = $state(makeView(FIELDS, { name: 'By status', kind: 'list', subitems: { field: 'parent' }, group: { field: 'status', collapsed: [] }, fields: shown }))
	const board = $state(makeView(FIELDS, { name: 'Board', kind: 'board', subitems: { field: 'parent', onCards: 'nested' }, group: { field: 'status', collapsed: [] }, fields: shown }))
</script>

<div class="flex flex-col gap-2">
	<SegmentedControl bind:value={display} label="Show sub-items as" options={DISPLAYS} />
	<div class="border-border h-[24rem] overflow-hidden rounded-lg border" data-testid="example-subitems">
		<ViewHost {source} {view} paneId="example-subitems" />
	</div>

	<h3 class="text-title mt-2 font-medium">Grouped: a sub-item stays under its parent</h3>
	<div class="border-border h-[22rem] overflow-hidden rounded-lg border" data-testid="example-subitems-grouped">
		<ViewHost {source} view={grouped} paneId="example-subitems-grouped" />
	</div>

	<h3 class="text-title mt-2 font-medium">On a board: a count on the parent's card</h3>
	<div class="border-border h-[22rem] overflow-hidden rounded-lg border" data-testid="example-subitems-board">
		<ViewHost {source} view={board} paneId="example-subitems-board" />
	</div>
</div>
