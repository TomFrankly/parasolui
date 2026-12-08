<!-- Rule 92: the same pane with its section label and row count below the floor, and at the floor (caption, 12) with each line's computed size read from the page. -->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'
	import Tiny from './92.dont.svelte'

	let section = $state<HTMLElement>()
	let foot = $state<HTMLElement>()
	const px = (node: HTMLElement | undefined) => (node ? `${Math.round(parseFloat(getComputedStyle(node).fontSize) * 100) / 100}px` : '')
	let sizes = $state({ section: '', foot: '' })
	$effect(() => {
		sizes = { section: px(section), foot: px(foot) }
	})
</script>

<Compare dontNote="The section label and the count are 10px: quiet, and hard to read at a glance." okNote="Both at the floor, the caption step (12). They stay quiet through the muted color, weight and place, not size.">
	{#snippet dont()}<Tiny />{/snippet}
	{#snippet ok()}
		<div class="pane">
			<div class="section font-semibold" bind:this={section}>Collection <span class="size font-normal">{sizes.section}</span></div>
			<div class="row">The Harvesters</div>
			<div class="row">The Card Players</div>
			<div class="foot" bind:this={foot}>400 rows <span class="size font-normal">{sizes.foot}</span></div>
		</div>
	{/snippet}
</Compare>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.section {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.row {
		font-size: var(--parasol-type-body);
	}
	.foot {
		align-self: flex-end;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	.size {
		margin-inline-start: var(--parasol-space-1);
		color: var(--subtle-foreground);
	}
</style>
