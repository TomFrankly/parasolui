<!-- Rule 52: the same selected row with a fill that hugs its label, and one that has the row's padding. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'

	const ROWS = ['Inbox', 'Drafts', 'Sent']
	let picked = $state('Drafts')
</script>

{#snippet list(hug: boolean)}
	<div class="list" data-hug={hug || undefined} role="listbox" aria-label={hug ? 'Folders, tight fill' : 'Folders, padded fill'}>
		{#each ROWS as row (row)}
			<div class="row parasol-focus-inset" role="option" tabindex="0" aria-selected={row === picked} {@attach press(() => (picked = row))}>
				<span class="fill"><ParasolIcon name="lucide:folder" class="size-4" />{row}</span>
			</div>
		{/each}
	</div>
{/snippet}

<Compare dontNote="The fill stops at the icon and the last letter. It reads as a box clipped around the text." okNote="The fill runs the row’s padding (0.5rem) past the icon and the label, and spans the row.">
	{#snippet dont()}{@render list(true)}{/snippet}
	{#snippet ok()}{@render list(false)}{/snippet}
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
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		text-align: start;
		cursor: pointer;
	}
	.fill {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	/* Kept: the fill is the row's, and the row has padding. */
	.list:not([data-hug]) .row {
		padding: 0 var(--parasol-space-2);
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	/* Broken: the fill is on the content, with no padding of its own. */
	[data-hug] .row {
		padding: 0 var(--parasol-space-2);
		&:hover:not([aria-selected='true']) .fill {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] .fill {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
</style>
