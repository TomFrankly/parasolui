<!-- Meter: one bar for a value in a range. The slider sets the value; the bar grows from the start. -->
<script lang="ts">
	import { Meter } from '@parasolui/ui/meter'
	import { Slider } from '@parasolui/ui/slider'

	let used = $state(64)
	const TOTAL = 128
</script>

<div class="flex max-w-md flex-col gap-3">
	<div class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
		<span class="text-label text-muted-foreground">Used</span>
		<Slider type="single" bind:value={used} min={0} max={TOTAL} aria-label="Storage used" />
	</div>

	<div class="flex flex-col gap-2">
		<div class="flex items-center gap-3">
			<span class="w-16">Storage</span>
			<Meter value={used} max={TOTAL} label="Storage" valueText="{used} of {TOTAL} GB" />
			<span class="w-24 text-end tabular-nums">{used} of {TOTAL} GB</span>
		</div>
		<div class="flex items-center gap-3">
			<span class="w-16">Battery</span>
			<Meter value={TOTAL - used} max={TOTAL} label="Battery" hue="green" valueText="{Math.round(((TOTAL - used) / TOTAL) * 100)}%" />
			<span class="w-24 text-end tabular-nums">{Math.round(((TOTAL - used) / TOTAL) * 100)}%</span>
		</div>
	</div>

	<p class="text-label text-muted-foreground">Drag the slider. Each bar is a Meter with its own `hue` and `max`, and the number sits beside it, so color is never the only signal.</p>
</div>
