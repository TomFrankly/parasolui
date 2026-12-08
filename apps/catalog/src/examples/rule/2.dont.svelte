<!-- Rule 2 broken on purpose: text in raw greys and at an opacity, measured on the theme's page. -->
<script lang="ts">
	import { contrast, mix, parseColor } from '../../../../../packages/tokens/build/theme/color'
	import { hexIn } from '../../checks.svelte'
	import { theme } from '../../theme.svelte'

	const LINES = [
		{ say: 'A title', color: '#333333', opacity: 1, how: '#333' },
		{ say: 'A secondary line', color: '#999999', opacity: 1, how: '#999' },
		{ say: 'A hint', color: '#333333', opacity: 0.4, how: '#333 at 40%' },
	]
	const page = $derived(parseColor(hexIn('surface.bg-0', theme.shown) ?? ''))
	const measured = $derived(
		LINES.map((line) => {
			const ink = parseColor(line.color)
			return { ...line, got: page && ink ? contrast(mix(page, ink, line.opacity), page) : undefined }
		}),
	)
	const one = (n: number) => (Math.floor(n * 10) / 10).toFixed(1)
</script>

<div class="lines">
	{#each measured as line (line.say)}
		<div class="line">
			<span class="say" style:color={line.color} style:opacity={line.opacity}>{line.say}</span>
			{#if line.got !== undefined}<span class="ratio">{line.how}: {one(line.got)} : 1{line.got < 4.5 ? ', under 4.5' : ''}</span>{/if}
		</div>
	{/each}
</div>

<style>
	.lines {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--parasol-space-0-5) var(--parasol-space-2);
	}
	.say {
		font-size: var(--parasol-type-body);
	}
	.ratio {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
</style>
