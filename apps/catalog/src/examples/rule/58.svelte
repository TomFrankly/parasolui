<!-- Rule 58: drag the width. One toolbar wraps onto a second line; the other drops its labels and stays one line. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SegmentedControl, shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import type { IconName } from '@parasolui/ui/icons'
	import { Slider } from '@parasolui/ui/slider'

	let width = $state(100)
	let a = $state('list')
	let b = $state('list')
	const OPTIONS: { value: string; label: string; icon: IconName; title: string }[] = [
		{ value: 'list', label: 'List', icon: 'lucide:list', title: 'List' },
		{ value: 'table', label: 'Table', icon: 'lucide:table', title: 'Table' },
		{ value: 'grid', label: 'Gallery', icon: 'lucide:layout-grid', title: 'Gallery' },
	]
	/** The room the long form needs; below it the short form shows. Measured from the bar, not the window. */
	let bar = $state<HTMLElement | null>(null)
	let roomy = $state(true)
	$effect(() => {
		if (!bar) return
		const watch = new ResizeObserver(([entry]) => (roomy = entry.contentRect.width >= 380))
		watch.observe(bar)
		return () => watch.disconnect()
	})
</script>

<div class="width grid-cols-[auto_minmax(0,14rem)]">
	<span>Pane width</span>
	<Slider type="single" bind:value={width} min={45} max={100} aria-label="Pane width" />
</div>

<div class="frame" style:width="{width}%">
	<p class="tag dont font-medium"><ParasolIcon name="lucide:circle-x" class="size-4" />Don’t: the toolbar wraps</p>
	<div class="bar wraps">
		<SegmentedControl bind:value={a} label="Layout (wraps)" options={OPTIONS} />
		<span class="end"><Button size="sm" variant="secondary"><ParasolIcon name="lucide:filter" class="size-4" />Filter</Button><Button size="sm"><ParasolIcon name="lucide:plus" class="size-4" />New entry</Button></span>
	</div>
	<p class="tag ok font-medium"><ParasolIcon name="lucide:circle-check" class="size-4" />Do: short forms when it is narrow</p>
	<div class="bar" bind:this={bar}>
		<SegmentedControl bind:value={b} label="Layout" labels={roomy ? 'show' : 'hide'} options={OPTIONS} />
		<span class="end">
			{#if roomy}
				<Button size="sm" variant="secondary"><ParasolIcon name="lucide:filter" class="size-4" />Filter</Button><Button size="sm"><ParasolIcon name="lucide:plus" class="size-4" />New entry</Button>
			{:else}
				<Button size="icon-sm" variant="secondary" aria-label="Filter" {@attach shellTooltip('Filter')}><ParasolIcon name="lucide:filter" class="size-4" /></Button>
				<Button size="icon-sm" aria-label="New entry" {@attach shellTooltip('New entry')}><ParasolIcon name="lucide:plus" class="size-4" /></Button>
			{/if}
		</span>
	</div>
</div>

<style>
	.width {
		display: grid;
		align-items: center;
		gap: var(--parasol-space-3);
		margin-bottom: var(--parasol-space-3);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.frame {
		min-width: 0;
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.tag {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		margin: 0 0 var(--parasol-space-2);
		font-size: var(--parasol-type-label);
		&.dont {
			color: var(--color-parasol-status-error);
		}
		&.ok {
			margin-top: var(--parasol-space-4);
			color: var(--color-parasol-status-ok);
		}
	}
	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		min-width: 0;
		&.wraps {
			flex-wrap: wrap;
		}
	}
	.end {
		display: flex;
		flex: none;
		gap: var(--parasol-space-1-5);
	}
</style>
