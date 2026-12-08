<!-- Rule 73: switch the font to a wide one. Widths tuned to Geist cut the text off; flexible ones let the row grow. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'
	import Tuned from './73.dont.svelte'

	let font = $state<'geist' | 'wide'>('geist')
	const family = $derived(font === 'wide' ? 'var(--parasol-font-mono)' : undefined)
	const ROWS = [
		{ name: 'Capture shortcut', action: 'Change' },
		{ name: 'Save folder', action: 'Choose folder' },
	]
</script>

<div class="top">
	<SegmentedControl
		bind:value={font}
		label="App font"
		options={[
			{ value: 'geist', label: 'Geist' },
			{ value: 'wide', label: 'Wide mono' },
		]}
	/>
</div>

<Compare dontNote="Every width here is a pixel count that fits its text in Geist. Switch to the wide font: the names end in an ellipsis and the buttons’ labels are cut off." okNote="No width is set. The name takes the room that is left and may wrap, and the button keeps its whole label. Switch the font: boxes grow and move, nothing is cut.">
	{#snippet dont()}<Tuned rows={ROWS} {family} />{/snippet}
	{#snippet ok()}
		<div class="rows" style:font-family={family}>
			{#each ROWS as row (row.name)}
				<div class="row">
					<span class="name leading-snug">{row.name}</span>
					<Button size="sm" variant="secondary" class="flex-none">{row.action}</Button>
				</div>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.top {
		display: flex;
		margin-bottom: var(--parasol-space-3);
	}
	.rows {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		min-height: var(--parasol-control-h-md);
		font-size: var(--parasol-type-body);
	}
	.name {
		flex: 1;
		min-width: 0;
	}
</style>
