<!-- Metric: a chart's big number. Pick a format; point at the compact one to see every digit. Count again replays the count-up (it doesn't run under reduced motion). -->
<script lang="ts">
	import { Metric, type ChartFormat } from '@parasolui/ui/chart'
	import { Button } from '@parasolui/ui/button'

	let key = $state(0)
	const rows: { label: string; value: number; format: ChartFormat }[] = [
		{ label: 'Number', value: 32956, format: 'number' },
		{ label: 'Compact', value: 1284000, format: 'compact' },
		{ label: 'Currency', value: 7462, format: 'currency' },
		{ label: 'Percent', value: 3.84, format: 'percent' },
		{ label: 'Duration', value: 192, format: 'duration' },
	]
</script>

<div class="flex max-w-xl flex-col gap-4">
	{#key key}
		<dl class="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-4">
			{#each rows as r (r.label)}
				<div class="flex flex-col gap-1">
					<dt class="text-label text-muted-foreground">{r.label}</dt>
					<dd><Metric value={r.value} format={r.format} /></dd>
				</div>
			{/each}
		</dl>
	{/key}
	<div><Button variant="outline" size="sm" onclick={() => key++}>Count again</Button></div>
</div>
