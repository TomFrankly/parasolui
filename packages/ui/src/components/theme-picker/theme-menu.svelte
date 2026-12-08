<!--
  The Theme control: a button labelled "Theme" (never the current theme's name: it keeps changing
  and says nothing about what the button does, rule 84) that opens ThemePicker in a popover. Pass
  `trigger` to draw your own control (a SidebarItem) from the trigger's props, and the app's `look`
  for the picker's Customize look page. `page` is the page it opens on; it goes back to the themes
  each time the popover closes. A pick closes it, as a pick-one menu does on macOS and in Notion,
  and focus goes back to the trigger, so ⌘Z right after is the app's, not the search field's.

    <ThemeMenu {theme} />
    <ThemeMenu {theme} {look} bind:open bind:page />    // open = true, page = 'look': straight to the look
    <ThemeMenu {theme} side="right">
      {#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
    </ThemeMenu>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import * as Popover from '../popover'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import ThemePicker, { type ThemePickerPage } from './theme-picker.svelte'
	import type { ThemeState } from '../../theme.svelte'
	import type { LookState } from '../../look.svelte'
	import { focusSettingRow, settingRowToFocus } from '../../desktop/setting-keys'

	let {
		theme,
		look,
		open = $bindable(false),
		page = $bindable('themes'),
		side = 'bottom',
		align = 'end',
		trigger,
	}: {
		theme: ThemeState
		/** The app's look (createLook): adds the picker's Customize look page. */
		look?: LookState
		open?: boolean
		/** The picker's page: 'themes', or 'look' to open on the look. */
		page?: ThemePickerPage
		side?: 'top' | 'right' | 'bottom' | 'left'
		align?: 'start' | 'center' | 'end'
		/** Your own control, from the trigger's props. Without it, a ghost "Theme" button. */
		trigger?: Snippet<[Record<string, unknown>]>
	} = $props()

	// Each time it opens fresh on the themes, unless the app asked for the look as it opened it.
	$effect(() => {
		if (!open) page = 'themes'
	})
	let content = $state<HTMLElement | null>(null)
	/** Opened on the look (the palette's Customize look): the keyboard starts on its first setting, not Back. */
	function onOpenAutoFocus(e: Event) {
		if (page !== 'look') return
		e.preventDefault()
		focusSettingRow(settingRowToFocus(content?.querySelector('.parasol-theme-look-body')))
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			{#if trigger}{@render trigger(props)}{:else}
				<Button {...props} variant="ghost" size="sm" data-testid="theme-open"><ParasolIcon name="lucide:palette" class="size-4" />Theme</Button>
			{/if}
		{/snippet}
	</Popover.Trigger>
	<Popover.Content bind:ref={content} {onOpenAutoFocus} {side} {align} sideOffset={6} collisionPadding={8} class="flex h-[min(34rem,var(--bits-popover-content-available-height))] w-auto flex-col p-0" data-testid="theme-menu">
		<ThemePicker {theme} {look} bind:page class="h-full" onpick={() => (open = false)} />
	</Popover.Content>
</Popover.Root>
