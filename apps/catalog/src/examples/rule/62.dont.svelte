<!-- Rule 62 broken on purpose: raw and fractional font sizes, none of them a step of the scale. -->
<script lang="ts">
	const LINES = [
		{ say: 'Settings', size: '17.5px', weight: 600 },
		{ say: 'Sync', size: '15px', weight: 600 },
		{ say: 'Sync runs every hour.', size: '13.5px', weight: 400 },
		{ say: 'Last synced', size: '0.78rem', weight: 500 },
		{ say: '2 minutes ago', size: '10px', weight: 400 },
	]
	let nodes = $state<HTMLElement[]>([])
	let sizes = $state<string[]>([])
	$effect(() => {
		sizes = nodes.map((node) => (node ? `${Math.round(parseFloat(getComputedStyle(node).fontSize) * 100) / 100}` : ''))
	})
</script>

<div class="lines">
	{#each LINES as line, i (line.say)}
		<div class="line">
			<span bind:this={nodes[i]} style:font-size={line.size} style:font-weight={line.weight}>{line.say}</span>
			<span class="size">{sizes[i]}</span>
		</div>
	{/each}
</div>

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
