<!-- ChartCard: the frame for a chart. The switcher picks the period; point at the line (or focus it and press ← →) and the big number and the sub line follow the day. Click a legend key to hide its series (the axis rescales); the table button shows the numbers as a table, its first column headed Day. A screen reader hears the change badge with what it compares against (`deltaLabel`). The second card keeps its number and sub line fixed (`follow={false}`): the day shows only in the tooltip. Turn on Loading to see both cards' skeletons, at the loaded cards' heights. -->
<script lang="ts">
	import { ChartCard, LineChart } from '@parasolui/ui/chart'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { Switch } from '@parasolui/ui/switch'
	import { days, previous, sum, visitors } from '../chart-data'

	let range = $state('30')
	let loading = $state(false)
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

<div class="flex max-w-xl flex-col gap-4">
	<label class="flex items-center gap-2"><Switch bind:checked={loading} /> Loading</label>
	<ChartCard
		title="Visitors"
		description="{days[30 - n]} – {days[29]}"
		value={sum(now)}
		delta={change}
		deltaLabel="vs. previous {n} days"
		rowHeader="Day"
		{loading}
		legend={[{ name: 'This period' }, { name: 'Previous period', color: 'var(--parasol-chart-compare)' }]}
	>
		{#snippet control()}
			<SegmentedControl bind:value={range} label="Period" {options} />
		{/snippet}
		<LineChart labels={days.slice(-n)} series={[{ name: 'This period', values: now }, { name: 'Previous period', values: before }]} compare />
	</ChartCard>
	<ChartCard title="Visitors per day" description="Last 30 days" value={sum(visitors)} delta={8.4} deltaLabel="vs. previous 30 days" follow={false} {loading} loadingHeight={160}>
		<LineChart labels={days} series={[{ name: 'Visitors', values: visitors }]} height={160} />
	</ChartCard>
</div>
