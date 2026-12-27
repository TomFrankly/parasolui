<!-- BarChart: weekly sign-ups by plan, stacked or side by side. Point at a column, or focus the chart and press ← →. The last card has values below 0: cancellations hang down from the zero line, the tooltip lists New before Canceled as the legend does and names the net `total` "Net", and each column has a full `titles` name ("Week of Oct 6, 2025") for the tooltip and the table while the axis keeps "Oct 6". Its table (the table button) has a Week column and a Net column. -->
<script lang="ts">
	import { BarChart, ChartCard } from '@parasolui/ui/chart'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { signups, weeks } from '../chart-data'

	let mode = $state('stacked')
	const options = [
		{ value: 'stacked', label: 'Stacked', title: 'Stacked' },
		{ value: 'grouped', label: 'Grouped', title: 'Side by side' },
	]
	const growth = [
		{ name: 'New', values: signups[1].values },
		{ name: 'Canceled', values: [-6, -9, -4, -12, -8, -5, -11, -7], color: 'var(--parasol-chart-compare)' },
	]
	const weekTitles = weeks.map((w) => `Week of ${w}, 2025`)
</script>

<div class="flex max-w-2xl flex-col gap-4">
	<ChartCard title="Sign-ups" description="Last 8 weeks" legend={signups.map((s) => ({ name: s.name }))}>
		{#snippet control()}<SegmentedControl bind:value={mode} label="Bars" {options} />{/snippet}
		<BarChart labels={weeks} series={signups} stacked={mode === 'stacked'} />
	</ChartCard>
	<ChartCard title="Free sign-ups" description="One series">
		<BarChart labels={weeks} series={[signups[0]]} height={160} />
	</ChartCard>
	<ChartCard title="Pro growth" description="Last 8 weeks" rowHeader="Week" legend={growth.map((s) => ({ name: s.name, color: s.color }))}>
		<BarChart labels={weeks} titles={weekTitles} series={growth} stacked total="Net" height={180} />
	</ChartCard>
</div>
