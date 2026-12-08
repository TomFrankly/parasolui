<!-- KpiRow: the top of a dashboard. Make the frame narrower and the tiles wrap. Below it, tiles as buttons that pick a list. -->
<script lang="ts">
	import { KpiRow, type KpiItem } from '@parasolui/ui/chart'
	import { previous, sum, visitors } from '../chart-data'

	let shown = $state('Broken')
	const counts: KpiItem[] = [
		{ label: 'Broken', value: 262 },
		{ label: 'Redirected', value: 216 },
		{ label: 'OK', value: 5706 },
	]
</script>

<div class="flex max-w-3xl flex-col gap-4">
	<div class="resize-x overflow-auto">
		<KpiRow
			items={[
				{ label: 'Visitors', value: sum(visitors), delta: 8.4, values: visitors },
				{ label: 'Revenue', value: 7462, format: 'currency', delta: 3.1, values: previous },
				{ label: 'Conversion', value: 3.84, format: 'percent', delta: -0.6, values: [4.1, 4, 3.9, 4.2, 3.8, 3.9, 3.84] },
				{ label: 'Avg. visit', value: 192, format: 'duration', delta: 5.0, values: [160, 170, 168, 181, 179, 192] },
			]}
		/>
	</div>
	<KpiRow items={counts.map((c) => ({ ...c, current: c.label === shown }))} onselect={(it) => (shown = it.label)} />
	<p class="text-label text-muted-foreground" data-testid="kpi-shown">Showing {shown}. With `onselect` each tile is a button and `current` marks the one in view; with `href` a tile is a link.</p>
</div>
