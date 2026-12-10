<!-- SHADCN_TOKENS: every CSS variable the shadcn components read, with its value in the theme on screen. -->
<script lang="ts">
	import { formatCount } from '@parasolui/ui/text'
	import { SHADCN_TOKENS } from '@parasolui/ui/shadcn-tokens'
	import { scrollStop } from '@parasolui/ui/desktop'
	import Code from '../../example/Code.svelte'

	let box = $state<HTMLElement | null>(null)
	/** Each length token's value where the table is (colours are drawn as swatches). */
	const lengths = $derived.by(() => {
		const style = box ? getComputedStyle(box) : null
		return Object.fromEntries(SHADCN_TOKENS.filter((token) => token.kind === 'length').map((token) => [token.name, style?.getPropertyValue(token.name).trim() ?? '']))
	})
</script>

<div class="flex flex-col gap-3">
	<div bind:this={box} class="grid max-h-56 grid-cols-[auto_auto_1fr] items-center gap-x-3 gap-y-1.5 overflow-y-auto rounded-md bg-background p-2 text-label parasol-focus-inset" {@attach scrollStop()}>
		{#each SHADCN_TOKENS as token (token.name)}
			{#if token.kind === 'color'}
				<span class="swatch size-4" style:background="var({token.name})"></span>
			{:else}
				<span class="text-caption text-muted-foreground tabular-nums">{lengths[token.name]}</span>
			{/if}
			<code class="select-text">{token.name}</code>
			<span class="text-muted-foreground">{token.use}</span>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">The {formatCount(SHADCN_TOKENS.length)} variables, each with what it paints. Scroll the table; change the theme and the swatches follow. Reach for the list when you build a tool that shows or overrides them, such as a theme editor. In a component you just write <code>var(--primary)</code>.</p>
	<Code
		code={`import { SHADCN_TOKENS } from '@parasolui/ui/shadcn-tokens'

for (const { name, use, kind } of SHADCN_TOKENS) {
	// '--primary', 'Default button, badge, …', 'color'
}`}
	/>
</div>

<style>
	.swatch {
		display: block;
		border-radius: var(--parasol-radius-6);
		box-shadow: inset 0 0 0 1px var(--border);
	}
</style>
