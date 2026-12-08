<!-- GroupHeader: a grouped list's headings. Each folds its group; one has a hue. -->
<script lang="ts">
	import { GroupHeader, type Hue } from '@parasolui/ui/group-header'

	const groups: { key: string; label: string; hue?: Hue; rows: string[] }[] = [
		{ key: 'planned', label: 'Planned', hue: 'blue', rows: ['Write the brief', 'Book the room'] },
		{ key: 'doing', label: 'In progress', rows: ['Draft the slides', 'Collect the numbers', 'Review the copy'] },
		{ key: 'none', label: 'No status', rows: [] },
	]
	let folded = $state<Record<string, boolean>>({ none: true })
</script>

<div class="flex w-64 flex-col items-start gap-1">
	{#each groups as g (g.key)}
		<GroupHeader label={g.label} hue={g.hue} count={g.rows.length} collapsed={folded[g.key]} ontoggle={() => (folded[g.key] = !folded[g.key])} />
		{#if !folded[g.key]}
			<ul class="flex flex-col gap-1 ps-7 text-body">
				{#each g.rows as row (row)}<li>{row}</li>{/each}
			</ul>
		{/if}
	{/each}
</div>
