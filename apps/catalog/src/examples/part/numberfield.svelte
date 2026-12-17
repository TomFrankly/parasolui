<!-- NumberField: numbers in settings rows. Type one, step it with Up and Down, or drag its unit. -->
<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { NumberField } from '@parasolui/ui/number-field'
	import { modKey } from '@parasolui/ui/pointer'

	let speed = $state(240)
	let accel = $state(0.08)
	let gravity = $state(9.8)
	let particles = $state(4000)
	let fps = $state<number | null>(null)
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-col">
		<SettingRow label="Run speed"><NumberField bind:value={speed} min={0} max={600} step={5} unit="px/s" label="Run speed" reset={240} /></SettingRow>
		<SettingRow label="Accel time"><NumberField bind:value={accel} min={0.01} max={1.5} step={0.001} unit="s" log label="Accel time" reset={0.08} /></SettingRow>
		<SettingRow label="Gravity"><NumberField bind:value={gravity} min={0} max={30} step={0.1} label="Gravity" /></SettingRow>
		<SettingRow label="Particles"><NumberField bind:value={particles} min={0} max={100000} step={100} label="Particles" /></SettingRow>
		<SettingRow label="Frame cap"><NumberField bind:value={fps} min={1} max={240} placeholder="60" unit="fps" label="Frame cap" /></SettingRow>
	</div>
	<p class="text-label text-muted-foreground">
		Drag a unit left or right: Shift lands on round values, {modKey} goes at a quarter of the speed, and Accel time drags on a log scale, so 0.01 to 0.1 gets as much drag as 0.1 to 1. Double-click a unit to go back to its default. In a field, Up and Down step (Shift for ten steps), and a typed value out of range is clamped when you leave. Digits are grouped (4,000) except while you edit. Frame cap has a placeholder: it can be left empty, and clearing it goes back to none.
	</p>
</div>
