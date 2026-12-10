<script lang="ts" module>
	export const also = ['part:menusurfaceclass']
</script>

<!--
  leaveMenu: a menu that unmounts (an {#if}, so Bits UI never plays its closing state) still gets
  the kit's menu exit. Pick an item; flip the switch to see it go with no exit.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { menuActionTextClass, menuItemClass, menuSurfaceClass } from '@parasolui/ui/overlay'
	import { leaveMenu, menuLeaveMs } from '@parasolui/ui/motion'
	import { pointerIntent } from '@parasolui/ui/pointer'
	import { Switch } from '@parasolui/ui/switch'

	const ITEMS = ['Rename', 'Duplicate', 'Archive']
	let open = $state(false)
	let active = $state(0)
	let exit = $state(true)
	let surface = $state<HTMLElement | null>(null)
	let opener = $state<HTMLElement | null>(null)
	let ms = $state(0)

	$effect(() => {
		if (!surface) return
		ms = menuLeaveMs(surface)
		surface.focus()
	})

	function dismiss() {
		// Just before the menu goes: the ghost is made from it while it is still in the page.
		if (exit) leaveMenu(surface)
		open = false
	}
	function close() {
		dismiss()
		opener?.focus()
	}
	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') active = (active + 1) % ITEMS.length
		else if (event.key === 'ArrowUp') active = (active - 1 + ITEMS.length) % ITEMS.length
		else if (event.key === 'Enter' || event.key === 'Escape') close()
		else return
		event.preventDefault()
	}
</script>

<div class="flex flex-col gap-3">
	<label class="flex items-center gap-2 text-label"><Switch bind:checked={exit} aria-label="Play the exit" />Play the exit with <code>leaveMenu</code></label>
	<div class="relative flex min-h-36 items-start">
		<Button bind:ref={opener} size="sm" variant="secondary" aria-haspopup="menu" aria-expanded={open} onclick={() => ((active = 0), (open = true))}>Open the menu</Button>
		{#if open}
			<div
				bind:this={surface}
				class="{menuSurfaceClass} absolute top-9 left-0 flex w-44 origin-top-left flex-col"
				data-slot="dropdown-menu-content"
				data-parasol-menu
				role="menu"
				tabindex="-1"
				aria-label="Actions"
				{onkeydown}
				onfocusout={(event) => {
					if (open && !surface?.contains(event.relatedTarget as Node | null)) dismiss()
				}}
				{@attach pointerIntent({ onhover: (row) => (active = Number(row.dataset.index)) })}
			>
				{#each ITEMS as item, i (item)}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div class="{menuItemClass} {menuActionTextClass}" role="menuitem" tabindex="-1" data-index={i} data-highlighted={i === active ? '' : undefined} onclick={close}>{item}</div>
				{/each}
			</div>
		{/if}
	</div>
	<p class="m-0 text-label text-muted-foreground">Open the menu and pick an item. With the switch on, a copy of the menu shrinks to 96% and fades{ms ? ` over ${ms}ms` : ''} while the real one is already gone. With it off, the menu just vanishes. The copy takes no clicks, focus or screen-reader attention.</p>
</div>
