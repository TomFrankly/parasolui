<!-- Tokens: a few of each family, drawn from the CSS variables themselves. Play runs the motion ones. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import Code from '../../example/Code.svelte'

	const COLOURS = ['--background', '--card', '--border', '--muted-foreground', '--foreground', '--primary', '--color-parasol-status-ok', '--color-parasol-status-warn', '--color-parasol-status-error']
	const SPACES = ['1', '2', '3', '4', '6', '8']
	const RADII = ['2', '4', '6', '8', '12', 'full']
	const TYPES = ['caption', 'label', 'body', 'title', 'heading']
	const SPEEDS = ['fast', 'base', 'slow', 'page']
	let moved = $state(false)
</script>

<div class="flex flex-col gap-3">
	<div class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5">
		<span class="text-(length:--parasol-type-label) text-muted-foreground">Color</span>
		<div class="flex flex-wrap gap-1.5">
			{#each COLOURS as c (c)}<span class="size-5 rounded-md border border-border" style:background="var({c})" aria-label={c} role="img"></span>{/each}
		</div>

		<span class="text-(length:--parasol-type-label) text-muted-foreground">Space</span>
		<div class="flex flex-wrap items-end gap-2">
			{#each SPACES as s (s)}
				<span class="flex flex-col items-center gap-1 text-(length:--parasol-type-caption) text-muted-foreground"><span class="bar" style:width="var(--parasol-space-{s})" style:height="var(--parasol-space-{s})"></span>{s}</span>
			{/each}
		</div>

		<span class="text-(length:--parasol-type-label) text-muted-foreground">Radius</span>
		<div class="flex flex-wrap gap-2">
			{#each RADII as r (r)}
				<span class="flex size-8 items-center justify-center border border-border bg-card text-(length:--parasol-type-caption) text-muted-foreground" style:border-radius="var(--parasol-radius-{r})">{r}</span>
			{/each}
		</div>

		<span class="text-(length:--parasol-type-label) text-muted-foreground">Type</span>
		<div class="flex flex-wrap items-baseline gap-3">
			{#each TYPES as t (t)}<span style:font-size="var(--parasol-type-{t})">{t}</span>{/each}
		</div>

		<span class="text-(length:--parasol-type-label) text-muted-foreground">Motion</span>
		<div class="flex items-center gap-3">
			<Button size="sm" variant="outline" onclick={() => (moved = !moved)}>Play</Button>
			<div class="flex w-40 flex-col gap-1">
				{#each SPEEDS as d (d)}
					<span class="runner text-(length:--parasol-type-caption) text-muted-foreground" data-moved={moved} style:transition-duration="var(--parasol-duration-{d})">{d}</span>
				{/each}
			</div>
		</div>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">A sample of each family. Press Play: each word moves over its own duration token. The Tokens section of this catalog lists every one.</p>
	<Code
		code={`/* parasol.css brings Light's and Dark's, and loads the rest when chosen. Every theme's, on its own: */
@import '@parasolui/tokens/shadcn';

.card {
	padding: var(--parasol-space-3);
	border-radius: var(--parasol-radius-8);
	background: var(--card);
	font-size: var(--parasol-type-body);
	transition: opacity var(--parasol-duration-base) var(--parasol-ease-standard);
}`}
	/>
</div>

<style>
	.bar {
		display: block;
		border-radius: var(--parasol-radius-2);
		background: var(--primary);
	}
	.runner {
		align-self: flex-start;
		transition-property: transform;
		transition-timing-function: var(--parasol-ease-standard);
	}
	.runner[data-moved='true'] {
		transform: translateX(var(--parasol-space-12));
	}
</style>
