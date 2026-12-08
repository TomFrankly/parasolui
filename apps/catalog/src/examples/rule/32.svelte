<!--
  Rule 32: open a list screen and press ↓. On one side focus is nowhere, so the key does nothing.
  On the other the list takes focus as it arrives, quietly: no row is lit until the first key.
  The kit has no initial-focus helper, so the arrival is written here.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { tick } from 'svelte'
	import type { Attachment } from 'svelte/attachments'
	import Compare from '../../example/Compare.svelte'

	type Side = 'dont' | 'ok'
	const PAGES = ['General', 'Shortcuts', 'Appearance']
	let onList = $state<Record<Side, boolean>>({ dont: false, ok: false })
	/** The row the keys are on. null: armed but not shown yet (a quiet arrival). */
	let cursor = $state<Record<Side, number | null>>({ dont: null, ok: null })
	let openers = $state<Record<Side, HTMLElement | null>>({ dont: null, ok: null })

	function enter(side: Side) {
		cursor[side] = null
		onList[side] = true
	}
	async function back(side: Side) {
		onList[side] = false
		if (side !== 'ok') return
		await tick()
		openers.ok?.focus()
	}

	function onkeydown(event: KeyboardEvent, side: Side) {
		const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
		if (!step) return
		event.preventDefault()
		const at = cursor[side]
		// The first key only shows the cursor. The next one moves it.
		cursor[side] = at === null ? 0 : (at + step + PAGES.length) % PAGES.length
	}

	/** The screen's main control takes focus when the screen arrives. */
	const arrive: Attachment<HTMLElement> = (node) => node.focus({ preventScroll: true })
</script>

{#snippet screen(side: Side)}
	<div class="screen min-h-36">
		{#if onList[side]}
			<div class="head">
				<Button size="sm" variant="ghost" onclick={() => back(side)}>Back</Button>
				<span class="font-medium">Settings</span>
			</div>
			<div
				class="list"
				data-focus-park
				role="listbox"
				tabindex="0"
				aria-label="Settings pages"
				aria-activedescendant={cursor[side] === null ? undefined : `rule32-${side}-${cursor[side]}`}
				onkeydown={(event) => onkeydown(event, side)}
				{@attach side === 'ok' && arrive}
			>
				{#each PAGES as page, i (page)}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div class="row" id="rule32-{side}-{i}" role="option" tabindex="-1" aria-selected={cursor[side] === i} onclick={() => (cursor[side] = i)}>{page}</div>
				{/each}
			</div>
		{:else}
			<Button size="sm" variant="secondary" bind:ref={openers[side]} onclick={() => enter(side)}>Open Settings</Button>
		{/if}
	</div>
{/snippet}

<Compare dontNote="Open Settings, then press ↓. Nothing happens: the button you pressed is gone and focus fell to the page. You Tab past Back to reach the rows." okNote="Open Settings, then press ↓. Focus is already in the list, with no row lit. The first ↓ shows the cursor on General, the next moves it. Back returns focus to the button.">
	{#snippet dont()}{@render screen('dont')}{/snippet}
	{#snippet ok()}{@render screen('ok')}{/snippet}
</Compare>

<style>
	.screen {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--parasol-space-2);
	}
	.screen > :global([data-slot='button']) {
		align-self: flex-start;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.list {
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		cursor: default;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
</style>
