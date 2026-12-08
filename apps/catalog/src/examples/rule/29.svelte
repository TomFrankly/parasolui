<!--
  Rule 29: the same modal card over the same two buttons. One leaves what is behind it reachable
  with Tab; the other makes it inert with inertWhile while the card is open.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { inertWhile } from '@parasolui/ui/inert'
	import { rememberFocus } from '@parasolui/ui/restore-focus'
	import { tick } from 'svelte'
	import type { Attachment } from 'svelte/attachments'
	import Compare from '../../example/Compare.svelte'

	type Side = 'dont' | 'ok'
	let open = $state<Side | null>(null)
	let presses = $state<Record<Side, number>>({ dont: 0, ok: 0 })
	let openers = $state<Record<Side, HTMLElement | null>>({ dont: null, ok: null })
	let restore: ReturnType<typeof rememberFocus> | null = null

	function show(side: Side) {
		restore = rememberFocus()
		open = side
	}
	async function close(side: Side) {
		open = null
		// After the update the background is no longer inert, so the opener can take focus (rule 27).
		await tick()
		restore?.({ fallback: () => openers[side] })
	}

	const focusFirst: Attachment<HTMLElement> = (node) => {
		node.querySelector<HTMLElement>('button')?.focus()
	}
</script>

{#snippet room(side: Side)}
	<div class="room min-h-36">
		{#if open === side}
			<div class="scrim"></div>
			<div class="card max-w-48" role="dialog" aria-modal={side === 'ok'} aria-label="Delete the file?" {@attach focusFirst}>
				<span class="font-medium">Delete the file?</span>
				<Button size="sm" onclick={() => close(side)} onkeydown={(event) => event.key === 'Escape' && close(side)}>Keep it</Button>
			</div>
		{/if}
		<div class="behind" {@attach inertWhile(() => side === 'ok' && open === 'ok')}>
			<Button size="sm" variant="secondary" bind:ref={openers[side]} onclick={() => show(side)}>Open the card</Button>
			<Button size="sm" variant="ghost" onclick={() => presses[side]++}>Archive ({presses[side]})</Button>
		</div>
	</div>
{/snippet}

<Compare dontNote="Open the card, then press Tab. Focus goes to the buttons behind it, and Space archives a file you can’t get at with the mouse." okNote="Open the card, then press Tab. The buttons behind are inert: no Tab stop, no click, not read out. The kit Dialog and Sheet do this themselves.">
	{#snippet dont()}{@render room('dont')}{/snippet}
	{#snippet ok()}{@render room('ok')}{/snippet}
</Compare>

<style>
	.room {
		position: relative;
		display: flex;
		flex-direction: column;
		justify-content: flex-start;
	}
	.behind {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-2);
	}
	.scrim {
		position: absolute;
		inset: calc(var(--parasol-space-2) * -1);
		z-index: 1;
		border-radius: var(--parasol-radius-6);
		background: color-mix(in oklab, var(--foreground) 18%, transparent);
	}
	.card {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		z-index: 2;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-2);
		margin-inline: auto;
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-lg);
		font-size: var(--parasol-type-body);
	}
</style>
