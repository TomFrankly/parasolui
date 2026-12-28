<!--
  The name of another thing a value points at (a linked row, a part, a person), as a strong,
  underlined text link with no box round it, as Notion draws a relation. With `onopen` it is a button that opens that thing (a click on it does not reach the row around it); `gone`
  strikes it through for a thing that no longer exists. A category or a label is a Tag,
  not this. `icon` is the thing's own icon (a page's: an icon value,
  an emoji or a picture), drawn before the name by the kit's Icon.

    <RefChip label="Board" onopen={() => open('part:board')} />
    <RefChip label="Launch plan" icon={{ type: 'emoji', emoji: '🚀' }} />
    <RefChip label="part:old-grid" gone />
-->
<script lang="ts">
	import type { ClassValue, HTMLAttributes } from 'svelte/elements'
	import Icon from '../icon-picker/icon.svelte'
	import { iconOf, type IconLike } from '../../icon-value/value'

	let {
		label,
		icon = null,
		gone = false,
		onopen,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'class'> & {
		/** The thing's name. */
		label: string
		/** The thing's own icon, before its name. */
		icon?: IconLike
		/** The thing no longer exists: muted and struck through, and never a button. */
		gone?: boolean
		/** Opens the thing; the chip is a button only when given. */
		onopen?: () => void
		/** Classes added to the chip. */
		class?: ClassValue
	} = $props()
	const shown = $derived(iconOf(icon))
</script>

{#snippet name()}{#if shown}<Icon value={shown} size="1.1em" class="parasol-ref-chip-icon" data-testid="ref-chip-icon" />{/if}{label}{/snippet}
{#if onopen && !gone}
	<button type="button" {...rest} class={['parasol-ref-chip', className]} onclick={(e) => (e.stopPropagation(), onopen())} onpointerdown={(e) => e.stopPropagation()}>{@render name()}</button>
{:else}
	<span {...rest} class={['parasol-ref-chip', className]} class:gone>{@render name()}</span>
{/if}

<style>
	.parasol-ref-chip {
		flex-shrink: 0;
		max-width: 100%;
		overflow: hidden;
		border-radius: var(--parasol-radius-2);
		color: var(--foreground);
		font-weight: var(--parasol-font-weight-medium);
		text-align: start;
		text-decoration: underline;
		text-decoration-color: color-mix(in srgb, currentColor 28%, transparent);
		text-decoration-thickness: 1px;
		text-underline-offset: 0.2em;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-ref-chip :global(.parasol-ref-chip-icon) {
		margin-inline-end: var(--parasol-space-1);
		vertical-align: -0.15em;
	}
	@media (hover: hover) {
		button.parasol-ref-chip:hover {
			text-decoration-color: currentColor;
		}
	}
	.parasol-ref-chip.gone {
		color: var(--muted-foreground);
		font-weight: inherit;
		text-decoration: line-through;
	}
</style>
