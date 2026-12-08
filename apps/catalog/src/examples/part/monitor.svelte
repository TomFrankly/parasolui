<!-- Monitor: a live value with a sparkline, in a row beside the settings that change it. -->
<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { Monitor } from '@parasolui/ui/monitor'
	import { NumberField } from '@parasolui/ui/number-field'

	let runSpeed = $state(240)
	let speed = $state(0)

	// A stand-in for a game: the runner speeds up to Run speed, stops, and goes again.
	$effect(() => {
		let frame = 0
		const start = performance.now()
		const tick = (now: number) => {
			const t = ((now - start) / 1000) % 2.4
			speed = t < 1.6 ? runSpeed * Math.min(1, t / 0.5) * (1 + 0.05 * Math.sin(t * 9)) : runSpeed * Math.max(0, 1 - (t - 1.6) / 0.3)
			frame = requestAnimationFrame(tick)
		}
		frame = requestAnimationFrame(tick)
		return () => cancelAnimationFrame(frame)
	})
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-col">
		<SettingRow label="Run speed"><NumberField bind:value={runSpeed} min={0} max={600} step={5} unit="px/s" label="Run speed" reset={240} /></SettingRow>
		<SettingRow label="Speed now"><Monitor value={speed} unit="px/s" digits={0} /></SettingRow>
	</div>
	<p class="text-label text-muted-foreground">Change Run speed and watch the line follow: the monitor shows the last three seconds, fitted to what it has seen.</p>
</div>
