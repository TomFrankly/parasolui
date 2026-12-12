<!--
  A tick box as a value: a yes-or-no shown in a table cell, a card or a list row. On its own it
  only shows the value; with `ontoggle` it is a button that flips it, and a click on it does not
  reach the row around it. For a setting or a form field with a label beside it, use Checkbox
  (@parasolui/ui/checkbox) or Switch.

    <CheckMark checked={row.tested} label="Tested" />
    <CheckMark checked={row.tested} label="Tested" ontoggle={() => (row.tested = !row.tested)} />
-->
<script lang="ts">
	import type { ClassValue, HTMLAttributes } from 'svelte/elements'

	let {
		checked,
		label,
		ontoggle,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'class'> & {
		/** Ticked when true. */
		checked: boolean
		/** The accessible name: what is ticked, usually the property's name. */
		label: string
		/** Called to flip the value; the mark is a button only when given. */
		ontoggle?: () => void
		/** Classes added to the mark. */
		class?: ClassValue
	} = $props()
</script>

{#snippet tick()}
	{#if checked}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>{/if}
{/snippet}

{#if ontoggle}
	<button
		type="button"
		{...rest}
		class={['parasol-check-mark', className]}
		role="checkbox"
		aria-checked={checked}
		aria-label={label}
		onclick={(e) => (e.stopPropagation(), ontoggle())}
		onpointerdown={(e) => e.stopPropagation()}
	>
		{@render tick()}
	</button>
{:else}
	<span {...rest} class={['parasol-check-mark', className]} role="checkbox" aria-checked={checked} aria-label={label} aria-disabled="true">{@render tick()}</span>
{/if}

<style>
	.parasol-check-mark {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		border-radius: var(--parasol-radius-4);
		border: 1px solid var(--control-border);
		color: var(--primary-foreground);
	}
	button.parasol-check-mark {
		cursor: pointer;
	}
	.parasol-check-mark[aria-checked='true'] {
		background: var(--primary);
		border-color: var(--primary);
	}
	.parasol-check-mark svg {
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
	}
</style>
