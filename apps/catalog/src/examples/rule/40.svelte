<!-- Rule 40: the same rows with colour used loosely, and with hues for kinds and StatusBadge for states. -->
<script lang="ts">
	import { StatusBadge, type StatusTone } from '@parasolui/ui/desktop'
	import { Tag } from '@parasolui/ui/tag'
	import type { Hue } from '@parasolui/tokens/hues'
	import Compare from '../../example/Compare.svelte'

	const ROWS: { name: string; kind: string; hue: Hue; state: string; tone: StatusTone }[] = [
		{ name: 'Roadmap', kind: 'Design', hue: 'teal', state: 'Synced', tone: 'ok' },
		{ name: 'Billing fix', kind: 'Bug', hue: 'red', state: 'Failed', tone: 'error' },
		{ name: 'Launch post', kind: 'Writing', hue: 'purple', state: 'Syncing', tone: 'info' },
	]
</script>

<Compare dontNote="Kinds are all gray, so they read only by word; states are colored tags, so the red “Bug” label and the red “Failed” state look like the same thing." okNote="A kind is a Tag in a hue. A state is a StatusBadge with a dot. “Bug” is red and still isn’t read as an error.">
	{#snippet dont()}
		<div class="rows">
			{#each ROWS as r (r.name)}
				<div class="row"><span class="name">{r.name}</span><Tag label={r.kind} size="sm" /><Tag label={r.state} size="sm" hue={r.tone === 'ok' ? 'green' : r.tone === 'error' ? 'red' : 'blue'} /></div>
			{/each}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="rows">
			{#each ROWS as r (r.name)}
				<div class="row"><span class="name">{r.name}</span><Tag label={r.kind} size="sm" hue={r.hue} /><StatusBadge tone={r.tone} label={r.state} /></div>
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
		gap: var(--parasol-space-2);
		height: var(--parasol-row-h);
		font-size: var(--parasol-type-body);
	}
	.name {
		flex: 1;
		min-width: 0;
	}
</style>
