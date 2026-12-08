<!--
  Rule 71: a code block in a dark theme, painted with bg-2 and with the code tokens. The lightness
  under each (OKLCH, 0 black to 1 white) is worked out from the theme's own token values.
-->
<script lang="ts">
	import { themeInfo, type Theme } from '@parasolui/tokens/themes'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { parseColor, toOklch } from '../../../../../packages/tokens/build/theme/color'
	import Compare from '../../example/Compare.svelte'
	import { hexIn } from '../../checks.svelte'

	const PICKS: { value: Theme; label: string }[] = [
		{ value: 'dark', label: 'Dark' },
		{ value: 'nordDark', label: 'Nord Dark' },
		{ value: 'hacker', label: 'Hacker' },
	]
	let picked = $state<Theme>('dark')

	const light = (path: string) => {
		const c = parseColor(hexIn(path, picked) ?? '')
		return c ? toOklch(c).l : undefined
	}
	const two = (n: number | undefined) => (n === undefined ? '?' : n.toFixed(2))
	const page = $derived(light('surface.bg-0'))
	const sunk = $derived(light('surface.bg-2'))
	const block = $derived(light('code.bg'))
	const verdict = (l: number | undefined) => (l === undefined || page === undefined ? '' : l < page - 0.002 ? 'darker than the page' : l > page + 0.002 ? 'lighter than the page' : 'the page color, shown by its edge')
</script>

<div class="top"><SegmentedControl bind:value={picked} label="Theme" options={PICKS} /></div>

{#snippet code(kept: boolean)}
	<div class="page ui-lab-{picked}" style:color-scheme={themeInfo[picked].scheme}>
		<p class="text leading-snug">Run <code class:kept>npm test</code> first.</p>
		<pre class:kept>const saved = await capture(page)
if (!saved) retry()</pre>
		<p class="read">Page {two(page)}, block {two(kept ? block : sunk)}: {verdict(kept ? block : sunk)}</p>
	</div>
{/snippet}

<Compare dontNote="Painted with bg-2, the step under the page. The code sinks into a darker hole. Try each theme." okNote="Painted with the code tokens. The block sits one step above the page. In Hacker, a near-black page, it keeps the page color and its edge shows it.">
	{#snippet dont()}{@render code(false)}{/snippet}
	{#snippet ok()}{@render code(true)}{/snippet}
</Compare>

<style>
	.top {
		display: flex;
		margin-bottom: var(--parasol-space-3);
	}
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		color: var(--foreground);
	}
	p {
		margin: 0;
	}
	.text {
		font-size: var(--parasol-type-body);
	}
	code,
	pre {
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		background: var(--color-parasol-bg-2);
		color: var(--foreground);
	}
	code {
		padding: var(--parasol-space-0-5) var(--parasol-space-1);
		border-radius: var(--parasol-radius-6);
		&.kept {
			background: var(--parasol-code-well);
			box-shadow: inset 0 0 0 1px var(--parasol-code-inline-edge);
		}
	}
	pre {
		margin: 0;
		padding: var(--parasol-space-2) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		overflow-x: auto;
		&.kept {
			background: var(--parasol-code-bg);
			color: var(--parasol-code-fg);
			box-shadow: inset 0 0 0 1px var(--parasol-code-edge);
		}
	}
	.read {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
</style>
