<!--
  Rule 21: each button opens a menu right under the pointer. Don't move the mouse after clicking:
  the first menu lights the row under the still pointer as well as the keyboard's row; the second
  waits for a real move.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { pointerIntent } from '@parasolui/ui/pointer-intent'
	import Compare from '../../example/Compare.svelte'
	import Eager from './21.dont.svelte'

	const ITEMS = ['Rename', 'Duplicate', 'Move to…', 'Archive']
	let open = $state<'dont' | 'ok' | null>(null)
	let active = $state(0)
	let list = $state<HTMLElement | null>(null)
	$effect(() => {
		if (open === 'ok') {
			active = 0
			list?.focus()
		}
	})

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') active = (active + 1) % ITEMS.length
		else if (event.key === 'ArrowUp') active = (active - 1 + ITEMS.length) % ITEMS.length
		else if (event.key === 'Enter' || event.key === 'Escape') open = null
		else return
		event.preventDefault()
	}
</script>

<Compare dontNote="Click, keep the mouse still. Two rows look active: Rename (the keyboard’s) and the one under the pointer. ↓ moves one of them." okNote="Click, keep the mouse still. Only Rename is active. Move the mouse and the pointer takes the row; press ↓ and the keyboard carries on from there.">
	{#snippet dont()}
		<div class="spot min-h-40">
			<Button size="sm" variant="secondary" onclick={() => (open = 'dont')}>Open the menu</Button>
			{#if open === 'dont'}<div class="over"><Eager items={ITEMS} onpick={() => (open = null)} /></div>{/if}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="spot min-h-40">
			<Button size="sm" variant="secondary" onclick={() => (open = 'ok')}>Open the menu</Button>
			{#if open === 'ok'}
				<div class="over">
					<div bind:this={list} class="menu" data-focus-park role="listbox" tabindex="0" aria-label="Actions" {onkeydown} onblur={() => (open = null)} {@attach pointerIntent({ onhover: (row) => (active = Number(row.dataset.index)) })}>
						{#each ITEMS as item, i (item)}
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<div class="row" role="option" tabindex="-1" aria-selected={i === active} data-index={i} data-active={i === active || undefined} onclick={() => (open = null)}>{item}</div>
						{/each}
					</div>
				</div>
			{/if}
		</div>
	{/snippet}
</Compare>

<style>
	.spot {
		position: relative;
		display: flex;
		justify-content: center;
		align-items: center;
	}
	/* Over the button, so the row is under the pointer that clicked. */
	.over {
		position: absolute;
		inset: 0 var(--parasol-space-2);
		display: flex;
		flex-direction: column;
		justify-content: center;
		z-index: 1;
	}
	.menu {
		display: flex;
		flex-direction: column;
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-lg);
	}
	.row {
		display: flex;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		cursor: default;
		&[data-active] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
</style>
