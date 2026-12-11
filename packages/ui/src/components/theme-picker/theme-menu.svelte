<!--
  The Theme control: a button labelled "Theme" (never the current theme's name: it keeps changing
  and says nothing about what the button does, rule 84) that opens ThemePicker in a popover. Pass
  `trigger` to draw your own control (a SidebarItem) from the trigger's props, and the app's `look`
  for the picker's Customize look page. `page` is the page it opens on; it goes back to the themes
  each time the popover closes. A pick closes it, as a pick-one menu does on macOS and in Notion,
  and focus goes back to the trigger, so ⌘Z right after is the app's, not the search field's.

  The picker's code loads apart from the button (picker-code), as the pointer rests on the button,
  it's pressed or tabbed to, or it opens: an app that only shows the button doesn't carry the
  picker. Opened before it's in, the popover shows the picker's search at its place (BrowserWait),
  and what's typed there carries over; if it doesn't load, it says so with Try again.

    <ThemeMenu {theme} />
    <ThemeMenu {theme} {look} bind:open bind:page />    // open = true, page = 'look': straight to the look
    <ThemeMenu {theme} side="right">
      {#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
    </ThemeMenu>
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte'
	import { createAttachmentKey } from 'svelte/attachments'
	import * as Popover from '../popover'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import type { ThemePickerPage } from './theme-picker.svelte'
	import { themePicker } from './picker-code.svelte'
	import BrowserWait from '../source-browser/browser-wait.svelte'
	import { handOver } from '../source-browser/hand-over'
	import { prefetchIntent } from '../../hover-intent'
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
	const Picker = $derived(themePicker.current)
	/** On the trigger, whichever draws it: fetches the picker's code ahead of the click. */
	const intent = { [createAttachmentKey()]: prefetchIntent(themePicker.preload) }
	// Opened from code (an app's Customize…) before the button was pointed at: fetched now.
	$effect(() => {
		if (open) themePicker.preload()
	})
	let content = $state<HTMLElement | null>(null)
	/** Typed in the wait's search before the picker arrived: handed to the picker's own search. */
	let typed = $state('')
	$effect(() => {
		if (!open) typed = ''
		else if (Picker) untrack((): void => void handOver(content, typed).then(() => (typed = '')))
	})
	const focusLook = () => focusSettingRow(settingRowToFocus(content?.querySelector('.parasol-theme-look-body')))
	/** Opened on the look before its code was in: its first setting takes the keyboard once it arrives. */
	let lookOnArrival = false
	/** Opened on the look (the palette's Customize look): the keyboard starts on its first setting, not Back. */
	function onOpenAutoFocus(e: Event) {
		if (page !== 'look') return
		if (!Picker) {
			lookOnArrival = true
			return
		}
		e.preventDefault()
		focusLook()
	}
	$effect(() => {
		if (!Picker || !lookOnArrival) return
		lookOnArrival = false
		if (untrack(() => open && page === 'look')) void tick().then(focusLook)
	})
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			{@const own = { ...props, ...intent }}
			{#if trigger}{@render trigger(own)}{:else}
				<Button {...own} variant="ghost" size="sm" data-testid="theme-open"><ParasolIcon name="lucide:palette" class="size-4" />Theme</Button>
			{/if}
		{/snippet}
	</Popover.Trigger>
	<Popover.Content bind:ref={content} {onOpenAutoFocus} {side} {align} sideOffset={6} collisionPadding={8} class="flex h-[min(34rem,var(--bits-popover-content-available-height))] w-auto flex-col p-0" data-testid="theme-menu">
		{#if Picker}
			<Picker {theme} {look} bind:page class="h-full" onpick={() => (open = false)} />
		{:else}
			<div class="parasol-theme-wait">
				<BrowserWait code={themePicker} bind:typed label="Theme" search={page !== 'look'} data-testid="theme-picker-wait" />
			</div>
		{/if}
	</Popover.Content>
</Popover.Root>

<style>
	/* The picker's width (theme-picker.svelte's), so nothing moves when it arrives. */
	.parasol-theme-wait {
		width: 20rem;
		max-width: 100%;
		height: 100%;
	}
</style>
