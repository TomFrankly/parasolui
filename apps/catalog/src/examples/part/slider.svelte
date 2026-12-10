<script lang="ts">
	import { Label } from '@parasolui/ui/label'
	import { Slider } from '@parasolui/ui/slider'
	import { modKey } from '@parasolui/ui/pointer'

	const uid = $props.id()
	let volume = $state(40)
	let range = $state([20, 60])
	let ease = $state(0.08)
</script>

<div class="flex max-w-sm flex-col gap-3">
	<div class="flex flex-col gap-2">
		<Label id="{uid}-volume">Volume</Label>
		<Slider type="single" bind:value={volume} min={0} max={100} step={5} aria-labelledby="{uid}-volume" aria-valuetext="{volume} percent" />
	</div>
	<div class="flex flex-col gap-2">
		<Label id="{uid}-price">Price range</Label>
		<Slider type="multiple" bind:value={range} min={0} max={100} thumbLabels={['Lowest price', 'Highest price']} />
	</div>
	<div class="flex flex-col gap-2">
		<Label id="{uid}-ease">Ease time (log scale)</Label>
		<Slider type="single" bind:value={ease} min={0.01} max={10} step={0.001} log aria-labelledby="{uid}-ease" aria-valuetext="{ease} seconds" />
	</div>
	<div class="flex flex-col gap-2">
		<Label id="{uid}-locked">Brightness (set by the system)</Label>
		<Slider type="single" value={70} min={0} max={100} disabled aria-labelledby="{uid}-locked" />
	</div>
	<p class="text-label text-muted-foreground">
		Volume: {volume}%, in steps of 5. Price: {range[0]} to {range[1]}; its thumbs stop at each other, and Home and End on one go as far as the other. Ease: {ease} s on a log scale, so 0.01 to 0.1 gets as much track as 1 to 10. Drag a thumb (Shift for round values, {modKey} for a quarter of the speed), or focus it and use the arrows (Shift or Page Up/Down for ten steps). The last slider is disabled.
	</p>
</div>
