<!--
  How a view shows groups with no rows (`view.group`, a `GroupRule`).

  The first table is grouped by Status and searched for "logo". Hide empty groups is off, so an
  unfiltered view shows every option; the search narrows the rows and the table leaves out the
  groups it emptied. Clear the search and To do, Doing and Done all show.

  The second table has `keepEmpty: true` on the same search: every group stays, with its count of
  0, and so does an empty "No Status". Turn on Group → Hide empty groups and they all go: that
  switch wins.

  The board is grouped by Owner, a reference. The app's resolver has `groupList`, so every person
  it lists is a column, cards or not: drag a card to Mia. `noValue: 'first'` puts "No Owner" first.
-->
<script lang="ts">
	import { onDestroy } from 'svelte'
	import { MemorySource, ViewHost } from '@parasolui/views'
	import { makeView, refResolver, setRefResolver, type Field } from '@parasolui/views/core'

	// The people an Owner can be. An app sets its one resolver when it starts; this example adds its
	// people to the catalog's for as long as it shows.
	const PEOPLE: Record<string, string> = { 'person:ana': 'Ana Ruiz', 'person:jun': 'Jun Sato', 'person:mia': 'Mia Chen', 'person:tom': 'Tom Baker' }
	const was = refResolver()
	setRefResolver({
		...was,
		resolve: (id) => (PEOPLE[id] ? { name: PEOPLE[id], kind: 'Person' } : (was?.resolve(id) ?? null)),
		groupList: (kinds) => (kinds?.includes('person') ? Object.keys(PEOPLE) : (was?.groupList?.(kinds) ?? [])),
	})
	onDestroy(() => setRefResolver(was))

	const FIELDS: Field[] = [
		{ id: 'task', name: 'Task', type: 'text', primary: true },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'todo', label: 'To do', hue: 'gray' }, { id: 'doing', label: 'Doing', hue: 'yellow' }, { id: 'done', label: 'Done', hue: 'green' }] },
		{ id: 'owner', name: 'Owner', type: 'ref', refKinds: ['person'] },
	]
	const TASKS: [string, string, string | null][] = [
		['Draw the logo', 'doing', 'person:jun'],
		['Pick the logo colors', 'doing', 'person:jun'],
		['Write the home page', 'done', 'person:ana'],
		['Pricing table', 'todo', 'person:ana'],
		['Book the venue', 'todo', null],
	]
	const rows = () => TASKS.map(([task, status, owner], i) => ({ id: `t${i + 1}`, values: { task, status, owner } }))

	const source = new MemorySource(FIELDS, rows())
	const plain = $state(makeView(FIELDS, { name: 'Search', search: 'logo', group: { field: 'status', collapsed: [] } }))
	const kept = $state(makeView(FIELDS, { name: 'Keep empty', search: 'logo', group: { field: 'status', collapsed: [], keepEmpty: true } }))
	const people = $state(makeView(FIELDS, { name: 'By owner', kind: 'board', group: { field: 'owner', collapsed: [], noValue: 'first' } }))
</script>

<div class="flex flex-col gap-2">
	<h3 class="text-title font-medium">Searched: the groups the search emptied are left out</h3>
	<div class="border-border h-[16rem] overflow-hidden rounded-lg border" data-testid="example-group-empty">
		<ViewHost {source} view={plain} paneId="example-group-empty" />
	</div>

	<h3 class="text-title mt-2 font-medium">keepEmpty: every group stays, and an empty "No Status"</h3>
	<div class="border-border h-[20rem] overflow-hidden rounded-lg border" data-testid="example-group-keep">
		<ViewHost {source} view={kept} paneId="example-group-keep" />
	</div>

	<h3 class="text-title mt-2 font-medium">Grouped by a reference: a column for everyone the app lists</h3>
	<div class="border-border h-[24rem] overflow-hidden rounded-lg border" data-testid="example-group-list">
		<ViewHost {source} view={people} paneId="example-group-list" />
	</div>
</div>
