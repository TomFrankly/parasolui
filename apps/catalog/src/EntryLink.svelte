<!--
  A link from one entry to another (a token to the token it's built from, to a rule that names
  it): the entry's name, and its summary or `note` beside it. It opens the entry in the pane.
-->
<script lang="ts">
	import { byId, kindOf } from './catalog'
	import { ui } from './ui.svelte'

	let { id, note }: { id: string; note?: string } = $props()
	const entry = $derived(byId.get(id))
</script>

{#if entry}
	<button type="button" class="link parasol-focus-inset" onclick={() => ui.show(id)}>
		<span class="name">{entry.kind === 'rule' ? `${entry.number}. ${entry.name}` : entry.name}</span>
		<span class="note">{note ?? kindOf(entry.kind).one}</span>
	</button>
{/if}

<style>
	.link {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
		width: 100%;
		min-height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		margin-inline: calc(-1 * var(--parasol-space-2));
		box-sizing: content-box;
		border-radius: var(--parasol-radius-6);
		background: transparent;
		font-size: var(--parasol-type-body);
		text-align: start;
		cursor: pointer;
		&:hover {
			background: var(--parasol-tint-hover);
		}
	}
	.name {
		flex: none;
		max-width: 70%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--primary-text);
	}
	.note {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		text-align: end;
		font-size: var(--parasol-type-label);
		color: var(--subtle-foreground);
	}
</style>
