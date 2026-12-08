<!-- Rule 62: the same panel in off-scale sizes and in the five steps, with each line's computed size read from the page. -->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'
	import OffScale from './62.dont.svelte'

	const LINES = [
		{ say: 'Settings', step: 'heading', weight: 'font-semibold' },
		{ say: 'Sync', step: 'title', weight: 'font-semibold' },
		{ say: 'Sync runs every hour.', step: 'body', weight: 'font-normal' },
		{ say: 'Last synced', step: 'label', weight: 'font-medium' },
		{ say: '2 minutes ago', step: 'caption', weight: 'font-normal' },
	]
	let nodes = $state<HTMLElement[]>([])
	let sizes = $state<string[]>([])
	$effect(() => {
		sizes = nodes.map((node) => (node ? `${Math.round(parseFloat(getComputedStyle(node).fontSize) * 100) / 100}` : ''))
	})
</script>

<Compare dontNote="Five lines, five sizes of their own, three of them fractional. The numbers are each line’s computed size." okNote="The same lines on the five steps. The numbers are read from the page: every one is a step, and weight tells a title from text.">
	{#snippet dont()}<OffScale />{/snippet}
	{#snippet ok()}
		<div class="lines">
			{#each LINES as line, i (line.step)}
				<div class="line">
					<span bind:this={nodes[i]} class={line.weight} style:font-size="var(--parasol-type-{line.step})">{line.say}</span>
					<span class="size">{line.step} {sizes[i]}</span>
				</div>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.lines {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1-5);
	}
	.line {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--parasol-space-2);
	}
	.size {
		flex: none;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
</style>
