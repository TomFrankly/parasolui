<script lang="ts">
	import { clampSize, keySize, maxSize, sizedKey, type SplitLimits } from '@parasolui/ui/desktop'
	import { Slider } from '@parasolui/ui/slider'
	import Code from '../../example/Code.svelte'

	let saved = $state(520)
	let total = $state(700)
	const limits: SplitLimits = $derived({ min: 240, max: 640, total, endMin: 320 })
	const shown = $derived(clampSize(saved, limits))
</script>

<div class="flex flex-col gap-3">
	<div class="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2">
		<span class="text-label text-muted-foreground">Saved width</span>
		<Slider type="single" bind:value={saved} min={0} max={900} step={10} aria-label="Saved width" />
		<span class="text-label tabular-nums">{saved}px</span>
		<span class="text-label text-muted-foreground">Split width (total)</span>
		<Slider type="single" bind:value={total} min={400} max={1200} step={10} aria-label="Split width" />
		<span class="text-label tabular-nums">{total}px</span>
	</div>
	<div class="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-lg border border-border p-3 text-label">
		<code>maxSize(limits)</code><span class="tabular-nums">{maxSize(limits)}</span>
		<code>clampSize({saved}, limits)</code><span class="font-semibold tabular-nums">{shown}</span>
		<code>keySize('ArrowRight', false, {shown}, limits)</code><span class="tabular-nums">{keySize('ArrowRight', false, shown, limits)}</span>
		<code>keySize('ArrowLeft', true, {shown}, limits)</code><span class="tabular-nums">{keySize('ArrowLeft', true, shown, limits)}</span>
		<code>keySize('Home', false, {shown}, limits)</code><span class="tabular-nums">{keySize('Home', false, shown, limits)}</span>
		<code>keySize('Enter', false, {shown}, limits)</code><span>{String(keySize('Enter', false, shown, limits))}</span>
		<code>sizedKey('ArrowLeft', 'end')</code><span>{sizedKey('ArrowLeft', 'end')}</span>
	</div>
	<p class="text-label text-muted-foreground">Move the sliders. The limits are min 240, max 640 and endMin 320: the start pane never goes past max, and never takes the 320px the end pane keeps.</p>
	<Code
		code={`import { clampSize, type SplitLimits } from '@parasolui/ui/desktop'

const limits: SplitLimits = { min: 240, max: 640, total: innerWidth, endMin: 320 }
const width = clampSize(savedWidth, limits)`}
	/>
</div>
