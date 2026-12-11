<!-- TimeField: times and durations in seconds. Drag anywhere on one to scrub it, or click to type. -->
<script module lang="ts">
	export const also = ['part:formatseconds']
</script>

<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { NumberField } from '@parasolui/ui/number-field'
	import { modKey } from '@parasolui/ui/pointer'
	import { formatSeconds, TimeField } from '@parasolui/ui/time-field'

	let start = $state(62.5)
	let end = $state(66.2)
	let length = $state(3723)
	let delay = $state(1.5)
	let cues = $state([
		{ start: 15.8, end: 18.4, text: 'Where were you last night?' },
		{ start: 18.9, end: 21.25, text: 'Out. Why does it matter?' },
		{ start: 22, end: 25.6, text: 'Because the door was open.' },
	])
</script>

<div class="flex flex-col gap-4">
	<div class="flex max-w-md flex-col">
		<SettingRow label="Start"><TimeField bind:value={start} max={end} label="Start" reset={0} /></SettingRow>
		<SettingRow label="End"><TimeField bind:value={end} min={start} label="End" /></SettingRow>
		<SettingRow label="Length"><TimeField bind:value={length} format="duration" step={1} decimals={0} label="Length" /></SettingRow>
		<SettingRow label="Total">{formatSeconds(end - start, { format: 'duration' })}</SettingRow>
		<SettingRow label="Delay"><NumberField bind:value={delay} min={0} max={10} step={0.1} unit="s" label="Delay" /></SettingRow>
	</div>

	<ul class="flex max-w-lg flex-col gap-1">
		{#each cues as cue, i (i)}
			<li class="flex items-center gap-1">
				<TimeField bind:value={cue.start} max={cue.end} decimals={2} step={0.01} look="quiet" label="Cue {i + 1} start" />
				<span class="text-muted-foreground" aria-hidden="true">→</span>
				<TimeField bind:value={cue.end} min={cue.start} decimals={2} step={0.01} look="quiet" label="Cue {i + 1} end" />
				<span class="ms-2 min-w-0 truncate">{cue.text}</span>
			</li>
		{/each}
	</ul>

	<p class="text-label text-muted-foreground">
		Press and drag a time left or right to scrub it: Shift lands on round values, {modKey} goes at a quarter of the speed. Click without dragging to type, with the time selected: 15.8, 1:02.5, 01:02:03.25, 90s, 1m30s and 1h 5m all work. Up and Down step (Shift for ten steps, {modKey} for finer ones), Escape drops what was typed, and Start double-clicks back to zero. The cue list uses the quiet look, which reads as text until you point at it.
	</p>
</div>
