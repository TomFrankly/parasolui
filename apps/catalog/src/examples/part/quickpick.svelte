<!-- quickPick: a dialog's short list of choices, each with its number; press 1, 2 or 3 (rule 31). -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { quickPick, quickPickKeys } from '@parasolui/ui/quick-pick'
	import ShortcutKeys from '@parasolui/ui/ShortcutKeys.svelte'

	const choices = ['Keep both', 'Replace', 'Skip']
	const keys = quickPickKeys(choices.map(() => true))
	let picked = $state('nothing yet')
</script>

<div class="flex flex-col gap-2">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="choices max-w-64" tabindex="0" role="group" aria-label="A file with that name exists" {@attach quickPick({ items: choices, onPick: (c) => (picked = c) })}>
		{#each choices as choice, i (choice)}
			<Button variant="ghost" size="sm" class="justify-between" onclick={() => (picked = choice)}>{choice}<ShortcutKeys keys={keys[i] ?? ''} /></Button>
		{/each}
	</div>
	<p class="caption">Click in the box and press 1, 2 or 3. Picked: {picked}.</p>
</div>

<style>
	.choices {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-1);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
