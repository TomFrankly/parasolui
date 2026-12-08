<!--
  Rule 73 broken on purpose: every box gets a pixel width that fits its text in the font it was
  first drawn in (Geist), the way a hand-tuned width does, so a wider font is ellipsised and clipped.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import type { Attachment } from 'svelte/attachments'

	let { rows, family }: { rows: { name: string; action: string }[]; family: string | undefined } = $props()

	/** Freeze a box at the width it has once the fonts are in: a width tuned to one font. */
	const tuned: Attachment<HTMLElement> = (node) => {
		document.fonts.ready.then(() => (node.style.width = `${Math.ceil(node.getBoundingClientRect().width)}px`))
	}
</script>

<div class="rows" style:font-family={family}>
	{#each rows as row (row.name)}
		<div class="row">
			<span class="name" {@attach tuned}>{row.name}</span>
			<span class="clip" {@attach tuned}><Button size="sm" variant="secondary">{row.action}</Button></span>
		</div>
	{/each}
</div>

<style>
	.rows {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-1-5);
		min-height: var(--parasol-control-h-md);
		font-size: var(--parasol-type-body);
	}
	.name {
		flex: none;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.clip {
		display: flex;
		flex: none;
		overflow: hidden;
	}
</style>
