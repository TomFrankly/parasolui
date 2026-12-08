<!-- Pointer intent: a list that opens under a still pointer. On, it attaches the kit's real pointerIntent; off, it is the plain list in pointer-intent.dont.svelte. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { pointerIntent } from '@parasolui/ui/pointer-intent'
	import { Switch } from '@parasolui/ui/switch'
	import Eager from './pointer-intent.dont.svelte'

	const ITEMS = ['Rename', 'Duplicate', 'Move to…', 'Archive']
	let on = $state(true)
	let open = $state(false)
	let active = $state(0)
	let list = $state<HTMLElement | null>(null)
	$effect(() => {
		if (!open || !list) return
		active = 0
		list.focus()
	})

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') active = (active + 1) % ITEMS.length
		else if (event.key === 'ArrowUp') active = (active - 1 + ITEMS.length) % ITEMS.length
		else if (event.key === 'Enter' || event.key === 'Escape') open = false
		else return
		event.preventDefault()
	}
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Pointer intent" />Pointer intent</label>
	<div class="spot min-h-40">
		<Button size="sm" variant="secondary" onclick={() => (open = true)}>Open the menu</Button>
		{#if open}
			<div class="over">
				{#if on}
					<!-- The kit's pointerIntent hands a row to the pointer only after a real move. -->
					<div bind:this={list} class="menu" data-focus-park role="listbox" tabindex="0" aria-label="Actions" {onkeydown} onblur={() => (open = false)} {@attach pointerIntent({ onhover: (row) => (active = Number(row.dataset.index)) })}>
						{#each ITEMS as item, i (item)}
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<div class="row" role="option" tabindex="-1" aria-selected={i === active} data-index={i} data-active={i === active || undefined} onclick={() => (open = false)}>{item}</div>
						{/each}
					</div>
				{:else}
					<Eager items={ITEMS} onclose={() => (open = false)} />
				{/if}
			</div>
		{/if}
	</div>
	<p class="caption">
		Click the button and keep the mouse still. The menu opens under the pointer. On, Rename stays the active row until you really move the
		mouse, and ↓ carries on from wherever the pointer left it. Off, the row under the still pointer takes over at once. Kit menus and lists
		always attach <code>pointerIntent</code>. Here the switch swaps a list that attaches the real one for a plain list without it.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.spot {
		position: relative;
		display: flex;
		justify-content: center;
		align-items: center;
	}
	/* Over the button, so a row is under the pointer that clicked. */
	.over {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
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
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
