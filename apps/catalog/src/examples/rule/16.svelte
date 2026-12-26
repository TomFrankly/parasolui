<!-- Rule 16: one shortcut drawn three ways, and the one way: a chip per key. -->
<script lang="ts">
	import { ShortcutKeys } from '@parasolui/ui/shortcut-keys'
	import Compare from '../../example/Compare.svelte'

	const ROWS = [
		{ label: 'Command palette', keys: '⌘K' },
		{ label: 'Capture this page', keys: '⌃⇧P' },
		{ label: 'Open in a new tab', keys: '⌘↵' },
	]
</script>

<Compare dontNote="Bare glyphs, one gray chip for the whole combo, and words: three looks for the same thing." okNote="ShortcutKeys splits a combo into its keys and draws each as a chip, everywhere.">
	{#snippet dont()}
		<div class="rows">
			<div class="row"><span>{ROWS[0].label}</span><span class="glyphs">⌘K</span></div>
			<div class="row"><span>{ROWS[1].label}</span><span class="combo">⌃⇧P</span></div>
			<div class="row"><span>{ROWS[2].label}</span><span class="glyphs">Cmd+Enter</span></div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="rows">
			{#each ROWS as row (row.label)}
				<div class="row"><span>{row.label}</span><ShortcutKeys always keys={row.keys} /></div>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.rows {
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-3);
		height: var(--parasol-row-h);
		font-size: var(--parasol-type-body);
	}
	.glyphs {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.combo {
		padding: 0 var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-tint-hover);
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
</style>
