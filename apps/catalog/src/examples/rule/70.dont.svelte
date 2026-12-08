<!-- Rule 70 broken on purpose: hand-styled <button>s, each with its own height, radius and hover, and no focus ring. -->
<script lang="ts">
	let { onsave }: { onsave: () => void } = $props()
</script>

<div class="set">
	<button type="button" class="mine primary" onclick={onsave}>Save</button>
	<button type="button" class="mine" onclick={onsave}>Cancel</button>
	<button type="button" class="mine" disabled>Disabled</button>
</div>

<style>
	.set {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.mine {
		height: 30px;
		padding: 0 14px;
		border: 1px solid var(--border);
		border-radius: 3px;
		font-size: var(--parasol-type-body);
		cursor: pointer;
		outline: none;
	}
	.mine:hover {
		background: var(--parasol-tint-hover);
	}
	.primary {
		border-color: var(--primary);
		background: var(--primary);
		color: var(--background);
	}
	.primary:hover {
		background: var(--primary);
		opacity: 0.8;
	}
</style>
