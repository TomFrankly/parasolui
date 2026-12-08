<!-- Sliding tab pill: the desktop SegmentedControl, with the sliding-tabs flag switched for the page while this example is open. -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { Switch } from '@parasolui/ui/switch'

	let on = $state(true)
	$effect(() => {
		setFlourishFlags({ 'sliding-tabs': on })
		return () => setFlourishFlags({})
	})

	let layout = $state('list')
	let range = $state('week')
	const layouts: { value: string; label: string; icon: IconName }[] = [
		{ value: 'list', label: 'List', icon: 'lucide:list' },
		{ value: 'table', label: 'Table', icon: 'lucide:table' },
		{ value: 'board', label: 'Board', icon: 'lucide:layout-list' },
	]
	const ranges = [
		{ value: 'day', label: 'Day' },
		{ value: 'week', label: 'Week' },
		{ value: 'month', label: 'Month' },
		{ value: 'year', label: 'Year' },
	]
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Sliding tab pill" />Sliding tab pill</label>
	<div class="flex flex-wrap items-center gap-3">
		<SegmentedControl bind:value={layout} label="Layout" options={layouts} />
		<SegmentedControl bind:value={range} label="Range" options={ranges} />
	</div>
	<p class="caption">
		Pick another option, or press ← and → on one. On, one pill slides from the old choice to the new one. Off, the fill blinks across. The kit
		ships this flag on. The switch sets the real <code>sliding-tabs</code> flag, for the whole page, while this example is open.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
