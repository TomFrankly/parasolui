<!--
  The hero's app: the chosen demo in a frame, and the switcher between demos under it.
  `fill` is the review page's form: the frame takes the window.
-->
<script lang="ts">
	import type { Component } from 'svelte'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { DEMOS } from './demos/registry'

	let { fill = false, start = DEMOS[0]?.id }: { fill?: boolean; start?: string } = $props()
	let current = $state(DEMOS.some((d) => d.id === start) ? start : DEMOS[0]?.id)
	let loaded = $state.raw<Record<string, Component>>({})
	$effect(() => {
		const d = DEMOS.find((x) => x.id === current)
		if (d && !loaded[d.id]) void d.load().then((c) => (loaded = { ...loaded, [d.id]: c }))
	})
	const App = $derived(loaded[current])
</script>

<div class={['flex min-h-0 min-w-0 flex-col gap-3', fill && 'h-full p-3']} data-demo-stage>
	<div class={['bg-background relative flex min-h-0 min-w-0 overflow-hidden rounded-xl border', fill ? 'flex-1' : 'h-full']} data-demo={current}>
		{#if App}
			{#key current}
				<App />
			{/key}
		{/if}
	</div>
	<div class="flex shrink-0 justify-center">
		<SegmentedControl bind:value={current} options={DEMOS.map((d) => ({ value: d.id, label: d.name, icon: d.icon }))} label="Demo app" fit={false} />
	</div>
</div>
