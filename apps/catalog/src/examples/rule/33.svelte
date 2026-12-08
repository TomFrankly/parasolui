<!--
  Rule 33: an effect as a free slider, and as the theme's own named levels. Both scenes are drawn
  in Hacker, a theme that offers effects; the levels and their values are read from the effects
  registry (@parasolui/tokens/effects). The glow here is drawn with the level's own radius and strength.
-->
<script lang="ts">
	import { effects, themeEffects, type EffectId } from '@parasolui/tokens/effects'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'
	import FreeRange from './33.dont.svelte'

	const offer = themeEffects.hacker!
	let preset = $state(offer.default)
	const options = offer.presets.map((id) => ({ value: id, label: offer.presetLabels[id] }))

	const info = effects as Record<EffectId, { label: string; levelLabels?: Record<string, string> }>
	const values = $derived(offer.values[preset])
	/** What Customize would show under the preset: every effect the theme offers and where it is set. */
	const custom = $derived(
		offer.offers.map((id) => {
			const at = values[id] ?? 'off'
			return { id, label: info[id].label, value: info[id].levelLabels?.[at] ?? (at === 'on' ? 'On' : at === 'off' ? 'Off' : at) }
		}),
	)
	const glow = $derived((effects.glow.vars as Record<string, { radius: string; strength: string }>)[values.glow ?? 'off'])
</script>

<Compare dontNote="Drag the slider. Any value is allowed, so the text can be blurred and faded until it can’t be read, and no check can cover every point." okNote="Pick a level. Each one is a fixed set of values the build has measured, and the text stays sharp at all three.">
	{#snippet dont()}<FreeRange />{/snippet}
	{#snippet ok()}
		<div class="scene ui-lab-hacker">
			<SegmentedControl bind:value={preset} label="Effects" {options} />
			<div class="text" class:lit={!!glow} style:--glow-r={glow?.radius} style:--glow-s={glow?.strength}>
				<p class="strong font-semibold">Capture saved</p>
				<p class="quiet">3 highlights, 2 notes</p>
			</div>
			<p class="custom leading-snug">
				Customize: {#each custom as c, i (c.id)}{i ? ' · ' : ''}{c.label} <span class="value">{c.value}</span>{/each}
			</p>
		</div>
	{/snippet}
</Compare>

<style>
	.scene {
		display: flex;
		flex-direction: column;
		align-items: start;
		gap: var(--parasol-space-3);
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		color: var(--foreground);
		color-scheme: dark;
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		&.lit {
			text-shadow: 0 0 var(--glow-r) color-mix(in oklab, currentColor var(--glow-s), transparent);
		}
	}
	p {
		margin: 0;
	}
	.strong {
		font-size: var(--parasol-type-title);
		color: var(--foreground-strong);
	}
	.quiet {
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
	.custom {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.value {
		color: var(--foreground-strong);
	}
</style>
