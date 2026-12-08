<!-- Heatmap: visits by weekday and hour, one hue from light to dark. Point at a cell, or focus the grid and use the arrow keys. -->
<script lang="ts">
	import { ChartCard, Heatmap } from '@parasolui/ui/chart'
	import { activity, hours, weekdays } from '../chart-data'
</script>

<div class="max-w-3xl">
	<ChartCard title="When people visit" description="Average visits by hour, last 4 weeks">
		<Heatmap rows={weekdays} columns={hours} values={activity} />
	</ChartCard>
</div>
