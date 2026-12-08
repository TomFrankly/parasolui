<!-- DonutChart: visitors by device. Point at a slice or a row, or focus the ring and press ← →. -->
<script lang="ts">
	import { ChartCard, DonutChart } from '@parasolui/ui/chart'
	import { devices } from '../chart-data'
</script>

<div class="max-w-md">
	<ChartCard title="Devices" description="Visitors, last 30 days">
		<DonutChart parts={devices} format="compact" centerLabel="Visitors" />
	</ChartCard>
</div>
