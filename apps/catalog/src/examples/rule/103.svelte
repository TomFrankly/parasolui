<!--
  Rule 103: open a card low in a small gallery and a page opens beside it, so the gallery drops
  to fewer columns. Don't: the browser keeps the top row still and the card you opened slides down,
  out of view. Do: keepInPlace holds the opened card where you clicked it.
-->
<script lang="ts">
	import { keepInPlace } from '@parasolui/views'
	import Compare from '../../example/Compare.svelte'

	const cards = Array.from({ length: 18 }, (_, i) => `Card ${i + 1}`)
	let opened = $state<{ dont: string | null; ok: string | null }>({ dont: null, ok: null })
	let okRoot = $state<HTMLElement>()

	const hold = {
		id: () => opened.ok,
		find: (id: string) => okRoot?.querySelector(`[data-row-id="${CSS.escape(id)}"]`),
	}
	const toggle = (side: 'dont' | 'ok', card: string) => (opened[side] = opened[side] === card ? null : card)
</script>

{#snippet gallery(side: 'dont' | 'ok')}
	<div class="frame" data-open={opened[side] ? '' : undefined}>
		{#if side === 'ok'}
			<div class="grid parasol-scroll-inset" bind:this={okRoot} {@attach keepInPlace(hold)} data-testid="rule103-ok">
				{@render cardsOf(side)}
			</div>
		{:else}
			<div class="grid parasol-scroll-inset" data-testid="rule103-dont">
				{@render cardsOf(side)}
			</div>
		{/if}
		<aside class="page" aria-label="Page" aria-hidden={!opened[side]}>
			{#if opened[side]}<strong>{opened[side]}</strong>{/if}
		</aside>
	</div>
{/snippet}

{#snippet cardsOf(side: 'dont' | 'ok')}
	{#each cards as card (card)}
		<!-- button-ok: a gallery card is the whole tile, drawn as the card, not a kit Button -->
		<button type="button" class="card" class:on={opened[side] === card} aria-pressed={opened[side] === card} data-row-id={card} onclick={() => toggle(side, card)}>{card}</button>
	{/each}
{/snippet}

<Compare dontNote="Scroll down and open a card in the bottom row: the columns drop and the card slides down, often out of view." okNote="The same gallery with keepInPlace: the card you opened stays where you clicked it when the page opens, and when it closes.">
	{#snippet dont()}{@render gallery('dont')}{/snippet}
	{#snippet ok()}{@render gallery('ok')}{/snippet}
</Compare>

<style>
	.frame {
		display: flex;
		width: 100%;
		height: calc(var(--parasol-space-12) * 4);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		overflow: hidden;
	}
	.grid {
		flex: 1 1 0;
		min-width: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--parasol-space-12) * 1.25), 1fr));
		align-content: start;
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-2);
	}
	.card {
		height: calc(var(--parasol-space-12) * 1.25);
		border-radius: var(--parasol-radius-4);
		background: var(--muted);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	.card.on {
		background: var(--accent);
		color: var(--accent-foreground);
		box-shadow: inset 0 0 0 2px var(--primary);
	}
	.page {
		flex: 0 0 auto;
		width: 0;
		overflow: hidden;
		border-left: 0 solid var(--border);
		padding-block: var(--parasol-space-3);
	}
	.frame[data-open] .page {
		width: 55%;
		border-left-width: 1px;
		padding-inline: var(--parasol-space-3);
	}
</style>
