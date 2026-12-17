<!-- formatChartValue, seriesColor, ticks: the helpers for a chart of your own. Type a number to see it in each format and the axis the charts would give it. -->
<script lang="ts" module>
	export const also = ['part:chartfocus']
</script>

<script lang="ts">
	import { chartAxisMax, chartTickValue, formatChartValue, seriesColor, ticks, type ChartFormat } from '@parasolui/ui/chart'
	import { Input } from '@parasolui/ui/input'

	let raw = $state('1284.5')
	const v = $derived(Number(raw) || 0)
	const formats: ChartFormat[] = ['number', 'compact', 'currency', 'percent', 'duration']
</script>

<div class="flex max-w-xl flex-col gap-4">
	<Input bind:value={raw} aria-label="Value" class="max-w-40" inputmode="decimal" />
	<table class="text-body">
		<tbody>
			{#each formats as f (String(f))}
				<tr><td class="pe-6 text-muted-foreground">{f}</td><td class="tabular-nums">{formatChartValue(v, f)}</td></tr>
			{/each}
			<tr><td class="pe-6 text-muted-foreground">ticks(v, 2)</td><td class="tabular-nums">{ticks(chartAxisMax([v]), 2).ticks.map((t) => chartTickValue(t)).join(' · ')}</td></tr>
		</tbody>
	</table>
	<div class="flex flex-wrap gap-2" aria-label="Series colors">
		{#each Array.from({ length: 8 }, (_, i) => i) as i (i)}
			<span class="flex items-center gap-1.5 text-label text-muted-foreground"><i class="size-3 rounded-sm" style:background={seriesColor(i)}></i>{i + 1}</span>
		{/each}
	</div>
</div>
