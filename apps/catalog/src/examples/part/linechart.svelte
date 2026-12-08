<!-- LineChart: this period against the previous one, dashed. Point at it, or focus it and press ← →. Turn off the comparison to see one series with its gradient. -->
<script lang="ts">
	import { LineChart, Legend } from '@parasolui/ui/chart'
	import { Switch } from '@parasolui/ui/switch'
	import { days, previous, visitors } from '../chart-data'

	let compare = $state(true)
	const series = $derived(compare ? [{ name: 'This period', values: visitors }, { name: 'Previous period', values: previous }] : [{ name: 'Visitors', values: visitors }])
</script>

<div class="flex max-w-2xl flex-col gap-3">
	<label class="flex items-center gap-2"><Switch bind:checked={compare} /> Compare with the previous period</label>
	{#if compare}<Legend items={[{ name: 'This period' }, { name: 'Previous period', color: 'var(--parasol-chart-compare)' }]} />{/if}
	<LineChart labels={days} {series} {compare} />
</div>
