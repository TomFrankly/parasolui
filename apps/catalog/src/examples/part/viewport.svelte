<!-- viewport: the window's size class and its two flags, live. Resize the window to see them change. -->
<script lang="ts">
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { BREAKPOINTS, viewport, type SizeClass } from '@parasolui/ui/viewport.svelte'

	let width = $state(window.innerWidth)
	const CLASSES: { size: SizeClass; range: string; means: string }[] = [
		{ size: 'phone', range: `Under ${BREAKPOINTS.phone}px`, means: 'One pane at a time. The sidebar is a drawer.' },
		{ size: 'compact', range: `Under ${BREAKPOINTS.compact}px`, means: 'Side by side. The sidebar starts as a rail.' },
		{ size: 'wide', range: `${BREAKPOINTS.compact}px and up`, means: 'Side by side. The sidebar starts open.' },
	]
</script>

<svelte:window bind:innerWidth={width} />

<div class="flex flex-col gap-3">
	<div class="flex flex-col gap-1.5">
		{#each CLASSES as c (c.size)}
			<div class="grid grid-cols-[5rem_8rem_1fr] items-baseline gap-3 text-label">
				<span><StatusBadge tone={viewport.size === c.size ? 'info' : 'neutral'} label={c.size} dot={false} /></span>
				<span class="text-muted-foreground">{c.range}</span>
				<span class="text-muted-foreground">{c.means}</span>
			</div>
		{/each}
	</div>
	<div class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-label">
		<span class="text-muted-foreground">Window width</span><span class="tabular-nums">{width}px</span>
		<code>viewport.size</code><span>{viewport.size}</span>
		<code>viewport.phone</code><span>{viewport.phone}</span>
		<code>viewport.compact</code><span>{viewport.compact}</span>
	</div>
	<p class="m-0 text-label text-muted-foreground">Resize the window. The class changes as the width crosses {BREAKPOINTS.phone}px and {BREAKPOINTS.compact}px. <code>compact</code> is true on a phone too.</p>
</div>
