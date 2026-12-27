<!-- LineChart: this period against the previous one, dashed. Point at it, or focus it and press ← →. Turn off the comparison to see one series with its gradient. Below: a rate with a threshold (`reference`), and a total whose axis starts near the data (`zero={false}`) so a small rise shows. -->
<script lang="ts">
	import { LineChart, Legend } from '@parasolui/ui/chart'
	import { Switch } from '@parasolui/ui/switch'
	import { days, previous, visitors } from '../chart-data'

	let compare = $state(true)
	const series = $derived(compare ? [{ name: 'This period', values: visitors }, { name: 'Previous period', values: previous }] : [{ name: 'Visitors', values: visitors }])
	const bounces = days.map((_, i) => +(1.4 + Math.sin(i / 2.3) * 0.6 + (i % 5) * 0.12).toFixed(2))
	let total = 2050
	const members = days.map((_, i) => (total += [2, 0, 3, 1, 4, 0, 2][i % 7] - (i % 9 === 0 ? 1 : 0)))
</script>

<div class="flex max-w-2xl flex-col gap-3">
	<label class="flex items-center gap-2"><Switch bind:checked={compare} /> Compare with the previous period</label>
	{#if compare}<Legend items={[{ name: 'This period' }, { name: 'Previous period', color: 'var(--parasol-chart-compare)' }]} />{/if}
	<LineChart labels={days} {series} {compare} />
	<LineChart labels={days} series={[{ name: 'Bounce rate', values: bounces }]} format="percent" reference={{ value: 5, label: 'Pause at 5%' }} height={160} label="Bounce rate per day, paused at 5%" />
	<LineChart labels={days} series={[{ name: 'Members', values: members }]} zero={false} height={160} label="Members per day" />
</div>
