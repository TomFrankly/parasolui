<!--
  A number whose digits roll to their new value when it changes (flourish 9, `number-roll`): each
  digit is a column of 0–9 that slides to its place, so 12 → 13 rolls only the last digit, and a
  digit that wasn't there (9 → 10) fades in. Use it for counts that change while you look: a
  sidebar row's count, a group's, a toolbar button's.

    <NumberRoll value={count} />
    <NumberRoll value={total} format={(n) => n.toLocaleString(undefined, { style: 'percent' })} />

  - The text is the formatted number as usual (copy, find and screen readers get "1,204"); the
    rolling columns are drawn over it with CSS, so they are never in the text.
  - Digits are tabular, so the width only changes when the number of digits does.
  - Transform and opacity only (design rule 12), as a CSS transition, so a change mid-roll turns
    it around. Reduced motion: the tokens are 0ms, the digits just change. With the flourish off
    it is the plain text.
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import { flourishOn } from '../../flourish/flag.svelte'

	let {
		value,
		format = (n: number) => n.toLocaleString(),
		class: className,
	}: {
		value: number
		/** The number as text (default `toLocaleString()`). Its digits roll; anything else (`,`, `%`) is drawn as is. */
		format?: (n: number) => string
		class?: string
	} = $props()

	const text = $derived(format(value))
	/** Each character with its place counted from the end, so the ones digit stays the ones digit. */
	const chars = $derived([...text].map((c, i, all) => ({ c, at: all.length - i, digit: c >= '0' && c <= '9' })))
	const rolls = $derived(flourishOn('number-roll'))

	// A place that turns up after the first draw (9 → 10) fades in; the first draw doesn't.
	let drawn = $state(false)
	$effect(() => {
		drawn = true
	})
	const enter = (el: HTMLElement) => {
		if (untrack(() => drawn)) el.classList.add('parasol-roll-enter')
	}
</script>

{#if rolls}
	<span class={['parasol-number-roll', className]} data-slot="number-roll">
		{#each chars as ch (ch.at)}
			{#if ch.digit}
				<span class="parasol-roll-digit" style:--parasol-roll-d={ch.c} {@attach enter}><span class="parasol-roll-glyph">{ch.c}</span></span>
			{:else}<span class="parasol-roll-char" {@attach enter}>{ch.c}</span>{/if}
		{/each}
	</span>
{:else}<span class={className} data-slot="number-roll">{text}</span>{/if}

<style>
	.parasol-number-roll {
		display: inline-flex;
		font-variant-numeric: tabular-nums;
		white-space: pre;
	}
	/* One place: its own digit, invisible, gives the size and the text; the column of 0–9 over it
	   slides so the digit shows. */
	.parasol-roll-digit {
		position: relative;
		display: inline-block;
		overflow: clip;
	}
	.parasol-roll-glyph {
		opacity: 0;
	}
	.parasol-roll-digit::after {
		content: '0\A 1\A 2\A 3\A 4\A 5\A 6\A 7\A 8\A 9';
		position: absolute;
		inset-inline: 0;
		top: 0;
		text-align: center;
		white-space: pre;
		/* Ten lines tall: each step is a tenth of it. */
		translate: 0 calc(var(--parasol-roll-d) * -10%);
		transition: translate var(--parasol-duration-slow) var(--parasol-ease-in);
		pointer-events: none;
	}
	.parasol-number-roll :global(.parasol-roll-enter) {
		animation: parasol-roll-in var(--parasol-duration-slow) var(--parasol-ease-in);
	}
	@keyframes parasol-roll-in {
		from {
			opacity: 0;
		}
	}
</style>
