<!-- Sparkline: a trend with no axes, beside a number or in a table cell. -->
<script lang="ts">
	import { Sparkline } from '@parasolui/ui/chart'
	import { visitors, previous } from '../chart-data'

	const rows = [
		{ name: 'Visitors', values: visitors, value: '32,956' },
		{ name: 'Returning', values: previous, value: '27,104', color: 'var(--parasol-chart-2)' },
		{ name: 'Errors', values: [9, 7, 8, 5, 6, 4, 3, 4, 2, 2], value: '2', color: 'var(--parasol-chart-3)' },
	]
</script>

<table class="w-full max-w-md text-body">
	<tbody>
		{#each rows as r (r.name)}
			<tr class="border-b border-border last:border-0">
				<td class="py-2 pe-3">{r.name}</td>
				<td class="w-40 py-2 pe-3"><Sparkline values={r.values} color={r.color} label="{r.name} over the last {r.values.length} days" /></td>
				<td class="py-2 text-end tabular-nums">{r.value}</td>
			</tr>
		{/each}
	</tbody>
</table>
