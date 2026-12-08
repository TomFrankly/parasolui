<!--
  Rule 27: open the inline editor and press Done. Done unmounts while it has focus. One side leaves
  focus on <body>; the other remembers the opener with rememberFocus and puts focus back on it.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Input } from '@parasolui/ui/input'
	import { rememberFocus } from '@parasolui/ui/restore-focus'
	import { tick } from 'svelte'
	import type { Attachment } from 'svelte/attachments'
	import Compare from '../../example/Compare.svelte'

	type Side = 'dont' | 'ok'
	let editing = $state<Side | null>(null)
	let names = $state<Record<Side, string>>({ dont: 'Roadmap', ok: 'Roadmap' })
	let landed = $state<Record<Side, string>>({ dont: '', ok: '' })
	let openers = $state<Record<Side, HTMLElement | null>>({ dont: null, ok: null })
	let restore: ReturnType<typeof rememberFocus> | null = null

	function open(side: Side) {
		// Before anything opens: this is the element focus goes back to.
		if (side === 'ok') restore = rememberFocus()
		editing = side
	}

	async function done(side: Side) {
		editing = null
		await tick()
		if (side === 'ok') restore?.({ fallback: () => openers.ok })
		const active = document.activeElement
		landed[side] = !active || active === document.body ? 'Focus is on <body>.' : `Focus is on “${active.textContent?.trim()}”.`
	}

	const focusField: Attachment<HTMLElement> = (node) => {
		node.querySelector('input')?.focus()
	}
</script>

{#snippet item(side: Side)}
	<div class="item">
		<div class="line">
			<span class="name font-medium">{names[side]}</span>
			<Button size="sm" variant="secondary" bind:ref={openers[side]} onclick={() => open(side)}>Rename</Button>
		</div>
		{#if editing === side}
			<div class="line" {@attach focusField}>
				<Input bind:value={names[side]} aria-label="Name" onkeydown={(event) => (event.key === 'Enter' || event.key === 'Escape') && done(side)} />
				<Button size="sm" onclick={() => done(side)}>Done</Button>
			</div>
		{/if}
		<p class="where min-h-4 leading-snug" aria-live="off">{landed[side]}</p>
	</div>
{/snippet}

<Compare dontNote="Press Rename, then Done. The editor closes and focus falls to the page. Press Tab: you start again from the top." okNote="Press Rename, then Done. Focus is back on Rename, so Tab carries on from there and Enter opens the editor again.">
	{#snippet dont()}{@render item('dont')}{/snippet}
	{#snippet ok()}{@render item('ok')}{/snippet}
</Compare>

<style>
	.item {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-body);
	}
	.where {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
