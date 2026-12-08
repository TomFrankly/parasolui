<!-- Rule 6 broken on purpose: selection as a border line, and a bare :hover that repaints the selected row. -->
<script lang="ts">
	const ROWS = ['Inbox', 'Drafts', 'Sent', 'Archive']
	let picked = $state('Drafts')
</script>

<div class="list" role="listbox" aria-label="Folders, selected with a line">
	{#each ROWS as row (row)}
		<button type="button" class="row" role="option" aria-selected={row === picked} onclick={() => (picked = row)}>{row}</button>
	{/each}
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
	}
	.row {
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border: 1px solid transparent;
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		text-align: start;
		cursor: pointer;
	}
	.row[aria-selected='true'] {
		border-color: var(--primary);
	}
	.row:hover {
		border-color: var(--border);
	}
</style>
