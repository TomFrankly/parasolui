<!-- Categorical hues: pick a hue and see its three roles (solid, text, tint) colour a calendar's card. -->
<script lang="ts">
	import { HUES, hueVars, type Hue } from '@parasolui/tokens/hues'
	import Code from '../../example/Code.svelte'
	import { press } from '../../press'

	let hue = $state<Hue>('violet')
	const vars = $derived(hueVars(hue))
	const hues: readonly Hue[] = HUES
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Hue">
		{#each hues as h (h)}
			<div class="dot parasol-focus size-5 rounded-full" role="radio" aria-checked={hue === h} aria-label={h} tabindex="0" style:--dot={hueVars(h).solid} {@attach press(() => (hue = h))}></div>
		{/each}
	</div>
	<div class="flex max-w-sm items-center gap-3 rounded-lg p-3" style:background={vars.tint}>
		<span class="h-9 w-1 flex-none rounded-full" style:background={vars.solid}></span>
		<div class="flex min-w-0 flex-col gap-0.5">
			<span class="text-(length:--parasol-type-body) font-semibold" style:color={vars.text}>Design review</span>
			<span class="text-(length:--parasol-type-label)" style:color={vars.text}>10:00 to 10:45 · {hue} calendar</span>
		</div>
	</div>
	<div class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-(length:--parasol-type-label)">
		<code>--parasol-hue-{hue}</code><span class="text-muted-foreground">the bar: a dot, a fill</span>
		<code>--parasol-hue-{hue}-text</code><span class="text-muted-foreground">the words and icons</span>
		<code>--parasol-hue-{hue}-tint</code><span class="text-muted-foreground">the soft backdrop</span>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Pick a hue. The card takes its three colors from that hue’s variables. Hues are for kinds of thing, never for a status.</p>
	<Code
		code={`/* CSS (parasol.css already brings each theme's hues). Every theme's, on its own: */
@import '@parasolui/tokens/hues.css';

import { HUES, hueVars, type Hue } from '@parasolui/tokens/hues'
const { solid, text, tint } = hueVars('${hue}')
<div style:background={tint} style:color={text}>Design review</div>`}
	/>
</div>

<style>
	.dot {
		background: var(--dot);
		cursor: default;
		transition: transform var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.dot[aria-checked='true'] {
		transform: scale(1.25);
		box-shadow:
			0 0 0 var(--parasol-space-0-5) var(--background),
			0 0 0 var(--parasol-space-1) var(--dot);
	}
</style>
