<!--
  Rule 36: one small page, switched between one number for all four spacing roles and the role
  tokens. Shown in one frame, not side by side: the page pad alone needs the pane's full width.
-->
<script lang="ts">
	import { Card, CardContent } from '@parasolui/ui/card'
	import { SegmentedControl } from '@parasolui/ui/desktop'

	let mode = $state<'flat' | 'roles'>('roles')
	const SECTIONS = [
		{ title: 'This week', cards: ['Plan', 'Notes', 'Budget'] },
		{ title: 'Later', cards: ['Offsite', 'Hiring'] },
	]
	const NOTES = {
		flat: 'Every space is the inset. The gap between cards equals the padding inside them, the space between sections and the page’s edge, so nothing groups.',
		roles: 'Gap, inset, section gap and page pad, each its own token. Cards sit closer to each other than to the next section, and the page has the most room.',
	}
</script>

<div class="example">
	<SegmentedControl
		bind:value={mode}
		label="Spacing"
		options={[
			{ value: 'flat', label: 'One number' },
			{ value: 'roles', label: 'Inside out' },
		]}
	/>
	<div class="page" data-mode={mode}>
		{#each SECTIONS as section (section.title)}
			<div class="section">
				<div class="heading font-medium">{section.title}</div>
				<div class="cards grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))]">
					{#each section.cards as card (card)}
						<Card style="--card-spacing: var(--inset)"><CardContent>{card}</CardContent></Card>
					{/each}
				</div>
			</div>
		{/each}
	</div>
	<p class="note leading-snug">Switch between the two. {NOTES[mode]}</p>
</div>

<style>
	.example {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-3);
	}
	/* Kept: each role has its own token, and they grow from the inside out. */
	.page {
		--gap: var(--parasol-gap);
		--inset: var(--parasol-inset);
		--section: var(--parasol-section-gap);
		--pad: var(--parasol-page-pad);
		display: flex;
		flex-direction: column;
		align-self: stretch;
		gap: var(--section);
		padding: var(--pad);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	/* Broken: one number for all four. */
	.page[data-mode='flat'] {
		--gap: var(--parasol-inset);
		--section: var(--parasol-inset);
		--pad: var(--parasol-inset);
	}
	.section {
		display: flex;
		flex-direction: column;
		gap: var(--gap);
	}
	.heading {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.cards {
		gap: var(--gap);
	}
	.note {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		text-wrap: pretty;
	}
</style>
