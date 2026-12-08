<!--
  Rule 107: UI text is never selectable. Don't: drag across the pane and its heading and rows
  highlight like a document. Do: the chrome selects nothing; the one value worth copying (the
  folder's path) is marked data-selectable, so it still selects.
-->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'

	const FOLDERS = ['Drafts', 'Articles', 'Notes']
</script>

{#snippet pane(side: 'dont' | 'ok')}
	<div class="pane" class:loose={side === 'dont'} data-testid="rule107-{side}">
		<div class="head font-semibold">Collections</div>
		{#each FOLDERS as f (f)}
			<div class="row">{f}</div>
		{/each}
		<div class="path">Path <span class="value" data-selectable={side === 'ok' ? '' : undefined}>~/Writing/Drafts</span></div>
	</div>
{/snippet}

<Compare dontNote="Drag across the pane: “Collections” and the folder rows highlight like text in a document." okNote="Drag across the pane: nothing in the chrome highlights. The path, marked data-selectable, still selects to copy.">
	{#snippet dont()}{@render pane('dont')}{/snippet}
	{#snippet ok()}{@render pane('ok')}{/snippet}
</Compare>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		width: 100%;
		padding: var(--parasol-space-1-5);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		background: var(--sidebar);
		font-size: var(--parasol-type-label);
	}
	/* select-ok: the rule's own "don't", shown so the reader can try it. */
	.pane.loose {
		-webkit-user-select: text;
		user-select: text;
	}
	.head {
		padding: var(--parasol-space-1) var(--parasol-space-2);
	}
	.row {
		padding: var(--parasol-space-1) var(--parasol-space-2);
		color: var(--muted-foreground);
	}
	.path {
		padding: var(--parasol-space-1) var(--parasol-space-2);
		color: var(--subtle-foreground);
	}
	.value {
		color: var(--foreground);
	}
</style>
