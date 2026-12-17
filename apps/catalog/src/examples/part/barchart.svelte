<!-- BarChart: weekly sign-ups by plan, stacked or side by side. Point at a column, or focus the chart and press ← →. The last card has values below 0: cancellations hang down from the zero line, and the stacked tooltip's Total is the net. -->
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
</script>

<div class="flex max-w-2xl flex-col gap-4">
	<ChartCard title="Sign-ups" description="Last 8 weeks" legend={signups.map((s) => ({ name: s.name }))}>
		{#snippet control()}<SegmentedControl bind:value={mode} label="Bars" {options} />{/snippet}
		<BarChart labels={weeks} series={signups} stacked={mode === 'stacked'} />
	</ChartCard>
	<ChartCard title="Free sign-ups" description="One series">
		<BarChart labels={weeks} series={[signups[0]]} height={160} />
	</ChartCard>
	<ChartCard title="Pro growth" description="Last 8 weeks" legend={growth.map((s) => ({ name: s.name, color: s.color }))}>
		<BarChart labels={weeks} series={growth} stacked height={180} />
	</ChartCard>
</div>
