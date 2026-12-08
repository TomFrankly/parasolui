<!-- DataTable: values compared by column. Sort from a header, move with the arrows, ↵ opens. -->
<script lang="ts">
	import { DataTable, type TableColumn, type TableSort } from '@parasolui/ui/desktop'

	type Flow = { id: string; name: string; captures: number; lastRun: string; daysAgo: number }
	const rows: Flow[] = [
		{ id: 'f1', name: 'Reading list', captures: 986, lastRun: 'Today', daysAgo: 0 },
		{ id: 'f2', name: 'Recipes', captures: 214, lastRun: 'Yesterday', daysAgo: 1 },
		{ id: 'f3', name: 'Job leads', captures: 37, lastRun: '3 days ago', daysAgo: 3 },
		{ id: 'f4', name: 'Book notes', captures: 452, lastRun: '5 days ago', daysAgo: 5 },
		{ id: 'f5', name: 'Gift ideas', captures: 18, lastRun: '2 weeks ago', daysAgo: 14 },
		{ id: 'f6', name: 'Research papers', captures: 731, lastRun: 'Today', daysAgo: 0 },
		{ id: 'f7', name: 'Travel plans', captures: 64, lastRun: 'Last month', daysAgo: 31 },
		{ id: 'f8', name: 'Watch later', captures: 305, lastRun: 'Yesterday', daysAgo: 1 },
	]
	const columns: TableColumn<Flow>[] = [
		{ key: 'name', label: 'Flow', compare: (a, b) => a.name.localeCompare(b.name) },
		{ key: 'captures', label: 'Captures', width: '6rem', align: 'end', compare: (a, b) => a.captures - b.captures },
		{ key: 'lastRun', label: 'Last run', width: '7rem', compare: (a, b) => b.daysAgo - a.daysAgo },
	]

	let selected = $state<string | null>('f1')
	let sort = $state<TableSort>(null)
	let opened = $state('')
</script>

<div class="flex flex-col gap-2">
	<div class="frame flex h-56 flex-col">
		<DataTable {columns} {rows} key={(r) => r.id} bind:selected bind:sort label="Flows" onopen={(r) => (opened = r.name)} />
	</div>
	<p class="caption">
		Click a header: ascending, descending, then the given order again. Click a row, then ↑ ↓ Home End move the selection; ↵ or a double-click opens it{opened ? ` (opened ${opened})` : ''}.
	</p>
</div>

<style>
	.frame {
		overflow: hidden;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
