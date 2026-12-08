<!-- ChartCard: the frame for a chart. The switcher picks the period; point at the line (or focus it and press ← →) and the big number and the sub line follow the day. Click a legend key to hide its series (the axis rescales); the table button shows the numbers as a table. -->
<script lang="ts">
	import { ChartCard, LineChart } from '@parasolui/ui/chart'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { days, previous, sum, visitors } from '../chart-data'

	let range = $state('30')
	const options = [
		{ value: '7', label: '7D', title: 'Last 7 days' },
		{ value: '14', label: '14D', title: 'Last 14 days' },
		{ value: '30', label: '30D', title: 'Last 30 days' },
	]
	const n = $derived(Number(range))
	const now = $derived(visitors.slice(-n))
	const before = $derived(previous.slice(-n))
	const change = $derived(((sum(now) - sum(before)) / sum(before)) * 100)
</script>

<div class="max-w-xl">
	<ChartCard
		title="Visitors"
		description="{days[30 - n]} – {days[29]}"
		value={sum(now)}
		delta={change}
		legend={[{ name: 'This period' }, { name: 'Previous period', color: 'var(--parasol-chart-compare)' }]}
	>
		{#snippet control()}
			<SegmentedControl bind:value={range} label="Period" {options} />
		{/snippet}
		<LineChart labels={days.slice(-n)} series={[{ name: 'This period', values: now }, { name: 'Previous period', values: before }]} compare />
	</ChartCard>
</div>
