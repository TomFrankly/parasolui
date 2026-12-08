<!-- Rule 23 broken on purpose: native title tooltips. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
</script>

<div class="bar">
	<Button size="icon-sm" variant="ghost" aria-label="Undo" title="Undo (⌘Z)"><ParasolIcon name="lucide:undo-2" class="size-4" /></Button>
	<Button size="icon-sm" variant="ghost" aria-label="Redo" title="Redo (⇧⌘Z)"><ParasolIcon name="lucide:redo-2" class="size-4" /></Button>
	<Button size="icon-sm" variant="ghost" aria-label="Pin" title="Pin"><ParasolIcon name="lucide:pin" class="size-4" /></Button>
</div>

<style>
	.bar {
		display: flex;
		justify-content: center;
		gap: var(--parasol-space-1);
	}
</style>
