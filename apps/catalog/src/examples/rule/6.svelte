<!-- Rule 6: the same list selected with a border line, and with a fill that keeps its colour under the pointer. -->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'
	import Lined from './6.dont.svelte'

	const ROWS = ['Inbox', 'Drafts', 'Sent', 'Archive']
	let picked = $state('Drafts')
</script>

<Compare dontNote="Selected is a line. Point at the selected row: the hover repaints it and the selection is gone." okNote="Selected is the stronger tint. Point at it: it keeps its fill, and only the other rows take the hover.">
	{#snippet dont()}<Lined />{/snippet}
	{#snippet ok()}
		<div class="list" role="listbox" aria-label="Folders, selected with a fill">
			{#each ROWS as row (row)}
				<div class="row parasol-focus-inset" role="option" tabindex="0" aria-selected={row === picked} {@attach press(() => (picked = row))}>{row}</div>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.list {
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		text-align: start;
		cursor: pointer;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
</style>
