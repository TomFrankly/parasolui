<!-- DataTable: values compared by column. Sort from a header, move with the arrows, ↵ opens. Row height picks `density`. Each column explains itself with a `tip` on its header; Captures' header also has a control (`header`) that shows the counts as percents. -->
<script lang="ts">
	import { DataTable, ROW_HEIGHTS, shellTooltip, type TableColumn, type TableDensity, type TableSort } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Select from '@parasolui/ui/select'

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
		{ key: 'name', label: 'Flow', compare: (a, b) => a.name.localeCompare(b.name), tip: 'The flow’s name, as it shows in the menu.' },
		{ key: 'captures', label: 'Captures', align: 'end', compare: (a, b) => a.captures - b.captures, tip: 'Pages and clips saved by the flow since it was made.' },
		{ key: 'lastRun', label: 'Last run', compare: (a, b) => b.daysAgo - a.daysAgo, tip: 'When the flow last saved something.' },
	]
	const total = rows.reduce((sum, r) => sum + r.captures, 0)

	let selected = $state<string | null>('f1')
	let sort = $state<TableSort>(null)
	let opened = $state('')
	let density = $state<TableDensity>('compact')
	let percent = $state(false)
</script>

<div class="flex flex-col gap-2">
	<label class="flex items-center gap-2 text-label">Row height
		<Select.Root type="single" bind:value={density}>
			<Select.Trigger size="sm" aria-label="Row height" data-testid="table-density">{ROW_HEIGHTS.find((h) => h.value === density)?.label}</Select.Trigger>
			<Select.Content align="start">
				{#each ROW_HEIGHTS as h (h.value)}<Select.Item value={h.value} label={h.label} />{/each}
			</Select.Content>
		</Select.Root>
	</label>
	<div class="frame flex h-56 flex-col">
		<DataTable {columns} {rows} key={(r) => r.id} bind:selected bind:sort {density} label="Flows" onopen={(r) => (opened = r.name)}>
			{#snippet header(column)}
				{#if column.key === 'captures'}
					<Button
						size="icon-xs"
						variant="ghost"
						class="text-muted-foreground aria-pressed:text-foreground"
						aria-label="Show as percent"
						aria-pressed={percent}
						onclick={() => (percent = !percent)}
						{@attach shellTooltip('Show as percent of all captures')}><ParasolIcon name="lucide:percent" /></Button
					>
				{/if}
			{/snippet}
			{#snippet cell(row, column)}
				<span class="truncate">{column.key === 'captures' && percent ? `${((row.captures / total) * 100).toFixed(1)}%` : String(row[column.key as keyof Flow])}</span>
			{/snippet}
		</DataTable>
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
