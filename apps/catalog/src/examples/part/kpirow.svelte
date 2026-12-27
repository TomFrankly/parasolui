<!-- KpiRow: the top of a dashboard. Make the frame narrower and the tiles wrap. Each tile's sub line says what its change compares with, and Conversion has an info tip. Turn on Loading to see the skeletons at the tiles' heights. Below it, tiles as buttons that pick a list. -->
<script lang="ts">
	import { KpiRow, type KpiItem } from '@parasolui/ui/chart'
	import { Switch } from '@parasolui/ui/switch'
	import { previous, sum, visitors } from '../chart-data'

	let shown = $state('Broken')
	let loading = $state(false)
	const counts: KpiItem[] = [
		{ label: 'Broken', value: 262 },
		{ label: 'Redirected', value: 216 },
		{ label: 'OK', value: 5706 },
	]
	const sub = 'vs. previous 30 days'
</script>

<div class="flex max-w-3xl flex-col gap-4">
	<label class="flex items-center gap-2"><Switch bind:checked={loading} /> Loading</label>
	<div class="resize-x overflow-auto">
		<KpiRow
			{loading}
			items={[
				{ label: 'Visitors', value: sum(visitors), delta: 8.4, values: visitors, sub },
				{ label: 'Revenue', value: 7462, format: 'currency', delta: 3.1, values: previous, sub },
				{ label: 'Conversion', value: 3.84, format: 'percent', delta: -0.6, values: [4.1, 4, 3.9, 4.2, 3.8, 3.9, 3.84], sub, tip: 'Visits that ended in a sign-up, out of all visits.' },
				{ label: 'Avg. visit', value: 192, format: 'duration', delta: 5.0, values: [160, 170, 168, 181, 179, 192], sub },
			]}
		/>
	</div>
	<KpiRow items={counts.map((c) => ({ ...c, current: c.label === shown }))} onselect={(it) => (shown = it.label)} />
	<p class="text-label text-muted-foreground" data-testid="kpi-shown">Showing {shown}. With `onselect` each tile is a button and `current` marks the one in view; with `href` a tile is a link.</p>
</div>
