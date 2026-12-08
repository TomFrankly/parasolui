<!-- ChartTooltip: what every chart shows on a mark, on the kit's tooltip surface. Drag the slider to move the mark; near the right edge the tooltip flips to the left. -->
<script lang="ts">
	import { ChartTooltip } from '@parasolui/ui/chart'
	import { Slider } from '@parasolui/ui/slider'

	let x = $state(120)
	let width = $state(0)
</script>

<div class="flex max-w-xl flex-col gap-3">
	<Slider type="single" bind:value={x} min={0} max={width || 480} aria-label="Mark position" />
	<div class="relative h-32 rounded-md bg-muted" bind:clientWidth={width}>
		<span class="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style:left="{x}px" style:top="96px" style:background="var(--parasol-chart-1)"></span>
		<ChartTooltip
			{x}
			y={96}
			{width}
			title="Nov 18"
			rows={[
				{ name: 'This period', value: '1,284', color: 'var(--parasol-chart-1)' },
				{ name: 'Previous period', value: '1,102', color: 'var(--parasol-chart-compare)' },
			]}
		/>
	</div>
</div>
