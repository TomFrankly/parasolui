<!--
  Rule 19: archive a note with no confirm. The toast offers Undo and never takes focus; ⌥T or F8
  goes to it, Esc comes back. The catalog's own Toaster draws it.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import ShortcutKeys from '@parasolui/ui/ShortcutKeys.svelte'
	import { isMacOs } from '@parasolui/ui/shortcut-keys'
	import { toaster } from '../../toaster'

	const mac = isMacOs()
	let notes = $state(5)
	let archived = $state(0)

	function archive() {
		if (notes === 0) return
		notes -= 1
		archived += 1
		toaster.show({
			status: 'success',
			title: 'Note archived',
			action: {
				label: 'Undo',
				undo: true,
				onClick: () => {
					notes += 1
					archived -= 1
				},
			},
		})
	}
</script>

<div class="demo">
	<div class="row">
		<Button size="sm" variant="secondary" onclick={archive}><ParasolIcon name="lucide:archive" class="size-4" />Archive a note</Button>
		<span class="count" aria-live="polite">{notes} in the inbox, {archived} archived</span>
	</div>
	<ol class="steps max-w-md">
		<li class="leading-snug">Press the button with ↵. A toast offers Undo, and focus stays on the button.</li>
		<li class="leading-snug"><span class="keys"><ShortcutKeys keys={mac ? ['⌥', 'T'] : ['Alt', 'T']} /> or <ShortcutKeys keys="F8" /></span> moves focus to Undo. Its countdown bar stops while focus or the pointer is on the toast.</li>
		<li class="leading-snug"><ShortcutKeys keys="↵" /> there runs Undo. <ShortcutKeys keys="esc" /> closes the toast instead and puts focus back on the button.</li>
	</ol>
</div>

<style>
	.demo {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.count {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	.steps {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1-5);
		margin: 0;
		padding-inline-start: var(--parasol-space-4);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		text-wrap: pretty;
	}
	.keys {
		white-space: nowrap;
	}
</style>
