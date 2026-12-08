<!-- RadarChart: two profiles on the same six spokes, here two museum departments' works by century. Point at a spoke, or focus the chart and press ← →. -->
<script lang="ts">
	import { ChartCard, RadarChart } from '@parasolui/ui/chart'
</script>

<div class="max-w-md">
	<ChartCard title="Works by century" legend={[{ name: 'Paintings' }, { name: 'Prints' }]}>
		<RadarChart
			axes={['1400s', '1500s', '1600s', '1700s', '1800s', '1900s']}
			series={[
				{ name: 'Paintings', values: [6, 11, 8, 7, 11, 0] },
				{ name: 'Prints', values: [1, 13, 10, 3, 11, 1] },
			]}
			max={15}
		/>
	</ChartCard>
</div>
