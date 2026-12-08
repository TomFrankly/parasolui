<!-- Rule 1 broken on purpose: a dashed drop zone. parasol-check doesn't read *.dont.svelte. -->
<div class="drop">Drop a file here</div>

<style>
	.drop {
		padding: var(--parasol-space-4);
		border: 1px dashed var(--border);
		border-radius: var(--parasol-radius-8);
		text-align: center;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
</style>
