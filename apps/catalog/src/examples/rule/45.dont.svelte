<!-- Rule 45 broken on purpose: icon buttons that each bring their own hover colour. -->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
</script>

<div class="bar">
	<button type="button" class="a" aria-label="Bold"><ParasolIcon name="lucide:bold" class="size-4" /></button>
	<button type="button" class="b" aria-label="Italic"><ParasolIcon name="lucide:italic" class="size-4" /></button>
	<button type="button" class="c" aria-label="Underline"><ParasolIcon name="lucide:underline" class="size-4" /></button>
</div>

<style>
	.bar {
		display: flex;
		justify-content: center;
		gap: var(--parasol-space-1);
	}
	button {
		display: grid;
		place-items: center;
		width: var(--parasol-control-h-md);
		height: var(--parasol-control-h-md);
		border-radius: var(--parasol-radius-6);
		cursor: pointer;
	}
	.a:hover {
		background: color-mix(in oklab, var(--primary) 25%, transparent);
	}
	.b:hover {
		background: var(--border);
	}
	.c:hover {
		background: color-mix(in oklab, var(--foreground) 3%, transparent);
	}
</style>
