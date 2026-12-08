<!--
  Rule 46: an About section beside a Stats section, under a search field and its button. One side
  sized each row and control where it was written; the other uses DetailFields, MeterList and
  controls of one height, in a grid that aligns at the top.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { DetailFields, DetailSection, SearchField } from '@parasolui/ui/desktop'
	import { MeterList } from '@parasolui/ui/meter'
	import Compare from '../../example/Compare.svelte'
	import ByHand from './46.dont.svelte'

	const ABOUT = [
		{ label: 'Height', value: '1.7 m' },
		{ label: 'Weight', value: '90.5 kg' },
		{ label: 'Habitat', value: 'Mountain' },
	]
	const STATS = [
		{ key: 'hp', label: 'HP', value: 78 },
		{ key: 'attack', label: 'Attack', value: 84 },
		{ key: 'speed', label: 'Speed', value: 100 },
	]
	let query = $state('')
</script>

<Compare dontNote="Look across the two sections: the third About row sits lower than the third Stats row, because one pitch is 30px and the other 27px. The button is taller than the search field beside it." okNote="DetailFields and MeterList rows are both --parasol-row-h with the same gap, so the rows line up across the sections, which start at the same top. The field and the button are one height.">
	{#snippet dont()}<ByHand about={ABOUT} stats={STATS} />{/snippet}
	{#snippet ok()}
		<div class="wrap">
			<div class="controls">
				<div class="field"><SearchField bind:value={query} placeholder="Search by name" /></div>
				<Button variant="secondary" size="sm">Filter</Button>
			</div>
			<div class="sections grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]">
				<DetailFields title="About" fields={ABOUT} />
				<DetailSection title="Stats"><MeterList items={STATS} max={100} label="Stats" /></DetailSection>
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.wrap {
		display: flex;
		flex-direction: column;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.field {
		flex: 1;
		min-width: 0;
	}
	.sections {
		display: grid;
		column-gap: var(--parasol-space-4);
		align-items: start;
	}
</style>
