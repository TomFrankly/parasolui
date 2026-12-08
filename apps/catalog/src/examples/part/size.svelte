<!-- Size classes: drag a width through the two breakpoints and read its class; the window's own class beside it. -->
<script lang="ts">
	import { BREAKPOINTS, sizeClassOf, type SizeClass } from '@parasolui/tokens/viewport'
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { Slider } from '@parasolui/ui/slider'
	import { viewport } from '@parasolui/ui/viewport.svelte'
	import Code from '../../example/Code.svelte'

	let width = $state(900)
	const size = $derived(sizeClassOf(width))
	const MEANS: Record<SizeClass, string> = {
		phone: 'One pane at a time. The sidebar is a drawer.',
		compact: 'Panes side by side. The sidebar starts as a rail.',
		wide: 'Panes side by side. The sidebar starts open.',
	}
	const CLASSES: SizeClass[] = ['phone', 'compact', 'wide']
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-sm flex-col gap-2">
		<div class="flex items-baseline justify-between gap-3 text-(length:--parasol-type-body)">
			<span>A window <span class="font-semibold tabular-nums">{width}px</span> wide is</span>
			<span class="flex gap-1.5">
				{#each CLASSES as c (c)}<StatusBadge tone={c === size ? 'info' : 'neutral'} label={c} dot={false} />{/each}
			</span>
		</div>
		<Slider type="single" bind:value={width} min={320} max={1600} step={10} aria-label="Window width" aria-valuetext="{width} pixels, {size}" />
		<span class="text-(length:--parasol-type-label) text-muted-foreground">{MEANS[size]}</span>
	</div>
	<div class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-(length:--parasol-type-label)">
		<code>BREAKPOINTS.phone</code><span class="text-muted-foreground">{BREAKPOINTS.phone}: narrower is phone</span>
		<code>BREAKPOINTS.compact</code><span class="text-muted-foreground">{BREAKPOINTS.compact}: narrower is compact, the rest is wide</span>
		<code>viewport.size</code><span class="text-muted-foreground">{viewport.size}: this window, right now</span>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Drag the slider across 720 and 1100 and watch the class change. The last line follows the real window: resize it.</p>
	<Code
		code={`import { BREAKPOINTS, sizeClassOf } from '@parasolui/tokens/viewport'

sizeClassOf(${width}) // '${size}'

// In an app, read the live one:
import { viewport } from '@parasolui/ui/viewport.svelte'
viewport.size`}
	/>
</div>
