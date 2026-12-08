<!--
  Rule 31: a menu with three fixed choices. Each row shows its number as a key chip and the keys
  1 to 3 pick at once. The kit has no quick-pick helper, so the few lines that read
  the digits are written here.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { rememberFocus } from '@parasolui/ui/restore-focus'
	import ShortcutKeys from '@parasolui/ui/ShortcutKeys.svelte'
	import { tick } from 'svelte'
	import type { Attachment } from 'svelte/attachments'
	import { press } from '../../press'

	const ITEMS = ['Visible area', 'Full page', 'Selection']
	let open = $state(false)
	let active = $state(0)
	let picked = $state('')
	let opener = $state<HTMLElement | null>(null)
	let restore: ReturnType<typeof rememberFocus> | null = null

	function show() {
		restore = rememberFocus()
		active = 0
		open = true
	}
	async function close(choice?: string) {
		if (choice) picked = choice
		open = false
		await tick()
		restore?.({ fallback: () => opener })
	}

	function onkeydown(event: KeyboardEvent) {
		// Numbers only for 2 to 9 rows that don't change while the menu is open.
		const digit = ITEMS.length >= 2 && ITEMS.length <= 9 && /^[1-9]$/.test(event.key) ? Number(event.key) : 0
		if (digit && digit <= ITEMS.length) close(ITEMS[digit - 1])
		else if (event.key === 'ArrowDown') active = (active + 1) % ITEMS.length
		else if (event.key === 'ArrowUp') active = (active - 1 + ITEMS.length) % ITEMS.length
		else if (event.key === 'Enter') close(ITEMS[active])
		else if (event.key === 'Escape') close()
		else return
		event.preventDefault()
	}

	const takeFocus: Attachment<HTMLElement> = (node) => node.focus()
</script>

<div class="demo">
	<div class="spot min-h-32">
		<Button size="sm" variant="secondary" bind:ref={opener} aria-haspopup="listbox" aria-expanded={open} onclick={() => (open ? close() : show())}>Take a screenshot</Button>
		{#if open}
			<div class="menu w-52" data-focus-park role="listbox" tabindex="0" aria-label="Screenshot" aria-activedescendant="rule31-{active}" {onkeydown} {@attach takeFocus}>
				{#each ITEMS as item, i (item)}
					<div class="row" id="rule31-{i}" role="option" tabindex="-1" aria-selected={i === active} {@attach press(() => close(item))}>
						<span class="name">{item}</span>
						<ShortcutKeys keys={String(i + 1)} />
					</div>
				{/each}
			</div>
		{/if}
	</div>
	<p class="note leading-snug">
		Open the menu and press 2. It picks Full page at once, with no arrowing first. {picked ? `Last pick: ${picked}.` : ''} The numbers fit here because the three rows never change while the menu is open. A list you search or filter gets none: there a digit is something you type.
	</p>
</div>

<style>
	.demo {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.spot {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-1);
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
		gap: var(--parasol-space-2);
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
	.name {
		flex: 1;
		min-width: 0;
	}
	.note {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		text-wrap: pretty;
	}
</style>
