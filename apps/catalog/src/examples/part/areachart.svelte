<!-- AreaChart: visitors by channel, stacked; the tooltip lists each part and the total. The dashed line is a goal for the total (`reference`), named at its right end. -->
<script lang="ts">
	import { AreaChart, ChartCard } from '@parasolui/ui/chart'
	import { channels, months } from '../chart-data'

	const total = channels.reduce((t, c) => t + c.values[c.values.length - 1], 0)
</script>

<div class="max-w-2xl">
	<ChartCard title="Visitors by channel" description="Jun – Nov" value={total} delta={6.2} legend={channels.map((c) => ({ name: c.name }))}>
		<AreaChart labels={months} series={channels} format="compact" reference={{ value: 25000, label: "Goal 25K" }} />
	</ChartCard>
</div>
