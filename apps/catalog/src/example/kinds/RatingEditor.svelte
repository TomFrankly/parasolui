<!--
  The Rating kind's editor: five stars to pick from, floating over the value. → and ← (or a digit)
  move, Enter keeps it and Esc drops it; ⌫ clears. A press outside keeps what's picked (rule 89).
  It hands back the number as text, or '' for none, which the number type reads.
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { clickAway } from '@parasolui/ui/click-away'
	import type { FieldEditorMove, FieldEditorProps } from '@parasolui/views'

	let { field, value, seed = null, count = 1, oncommit, oncancel }: FieldEditorProps = $props()

	// It opens on the value, or on the digit that started the edit.
	let at = $state(untrack(() => (seed && /^[0-5]$/.test(seed) ? Number(seed) : typeof value === 'number' ? Math.max(0, Math.min(5, Math.round(value))) : 0)))
	let done = false
	let group = $state<HTMLElement>()

	function keep(n = at, move: FieldEditorMove = null) {
		if (done) return
		done = true
		oncommit(n ? String(n) : '', move)
	}
	function drop() {
		if (done) return
		done = true
		oncancel()
	}
	// The keyboard is on the picked star (or the first, with none picked).
	$effect(() => {
		group?.querySelector<HTMLElement>(`[data-star="${at || 1}"]`)?.focus()
	})

	function onkeydown(e: KeyboardEvent) {
		// The table's own keys mustn't see a key the picker used.
		e.stopPropagation()
		if (e.key === 'ArrowRight' || e.key === 'ArrowUp') at = Math.min(5, at + 1)
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') at = Math.max(0, at - 1)
		else if (/^[0-5]$/.test(e.key)) at = Number(e.key)
		else if (e.key === 'Backspace' || e.key === 'Delete') at = 0
		else if (e.key === 'Enter' || e.key === ' ') keep(at, e.key === 'Enter' ? 'down' : null)
		else if (e.key === 'Tab') keep(at, e.shiftKey ? 'left' : 'right')
		else if (e.key === 'Escape') drop()
		else return
		e.preventDefault()
	}
</script>

<div class="rating-editor" {@attach clickAway(() => keep(at, null))} data-testid="rating-editor">
	<!-- svelte-ignore a11y_interactive_supports_focus (the stars inside take the focus, one at a time) -->
	<div class="stars" role="radiogroup" aria-label={field.name} bind:this={group} {onkeydown}>
		{#each [1, 2, 3, 4, 5] as n (n)}
			<Button variant="ghost" size="icon-sm" role="radio" aria-checked={n === at} aria-label="{n} of 5" tabindex={n === (at || 1) ? 0 : -1} data-star={n} class={n <= at ? 'on' : 'off'} onclick={() => keep(n)} data-testid="rating-pick-{n}"><ParasolIcon name="lucide:star" class="size-4" /></Button>
		{/each}
	</div>
	<Button variant="ghost" size="sm" class="text-muted-foreground" onclick={() => keep(0)} data-testid="rating-clear">Clear</Button>
	{#if count > 1}<p class="count">Sets {count} values</p>{/if}
</div>

<style>
	.rating-editor {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-1);
		width: max-content;
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-6);
		background: var(--popover);
		box-shadow: var(--parasol-elevation-popover-ring);
	}
	.stars {
		display: flex;
	}
	.stars :global(.on svg *) {
		fill: currentColor;
	}
	.stars :global(.off) {
		color: var(--muted-foreground);
	}
	.count {
		flex-basis: 100%;
		margin: 0 var(--parasol-space-1-5) var(--parasol-space-0-5);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
</style>
