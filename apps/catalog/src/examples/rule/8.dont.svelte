<!-- Rule 8 broken on purpose: fields with a grey fill and an accent-coloured focus border and ring. -->
<script lang="ts">
	let name = $state('')
	let note = $state('')
</script>

<div class="fields">
	<input class="field parasol-field-text" bind:value={name} placeholder="Search options…" aria-label="Search options (tinted)" />
	<textarea class="field area parasol-field-text" bind:value={note} placeholder="Add a note" aria-label="Note (tinted)"></textarea>
</div>

<style>
	.fields {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.field {
		width: 100%;
		height: 32px;
		padding: 4px 10px;
		border: 1px solid transparent;
		border-radius: var(--parasol-radius-8);
		background: var(--muted);
		font-size: var(--parasol-type-body);
		outline: none;
	}
	.area {
		height: 64px;
		padding: 8px 10px;
		resize: none;
	}
	.field:focus {
		border-color: var(--primary);
		box-shadow: 0 0 0 3px color-mix(in oklab, var(--primary) 35%, transparent);
	}
</style>
