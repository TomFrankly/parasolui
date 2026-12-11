<!--
  The Theme control: a button labelled "Theme" (never the current theme's name: it keeps changing
  and says nothing about what the button does, rule 84) that opens ThemePicker in a popover. Pass
  `trigger` to draw your own control (a SidebarItem) from the trigger's props, and the app's `look`
  for the picker's Customize look page. `page` is the page it opens on; it goes back to the themes
  each time the popover closes. A pick closes it, as a pick-one menu does on macOS and in Notion,
  and focus goes back to the trigger, so ⌘Z right after is the app's, not the search field's.

  The picker's code loads apart from the button (picker-code): once the app's first content has
  drawn and the browser is idle (whenFirstContent), or sooner as the pointer rests on the button,
  it's pressed or tabbed to, or it opens. An app's first load doesn't carry the picker, and it's in
  before anyone reaches for it. Opened before it's in, the popover waits for it up to the spinner
  delay (300ms) and then opens on the picker's search at its place (BrowserWait), whose typing
  carries over; if the code doesn't load, it says so with Try again, and opening it again retries.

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
	import { handOver, type WaitCaret } from '../source-browser/hand-over'
	import { BUSY_DELAY_MS } from '../../delayed-busy.svelte'
	import { whenFirstContent } from '../../first-content'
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
	// In before anyone can reach for it: once the app's first content has drawn.
	$effect(() => whenFirstContent(themePicker.preload))
	// Opened from code (an app's Customize…) before it was in: fetched now. Opened again after it
	// failed: fetched again (the wait then shows as a first open does, not the old failure).
	$effect(() => {
		if (open) untrack(() => (themePicker.error ? void themePicker.load() : themePicker.preload()))
	})
	/**
	 * Asked to open before the code is in, the popover waits for it up to the spinner delay, so a
	 * quick arrival opens on the whole picker, as if it had always been there (one focus move, no
	 * placeholder). Only a longer wait, or a failure, opens on the wait.
	 */
	let waited = $state(false)
	$effect(() => {
		if (!open) return void (waited = false)
		if (Picker || waited) return
		if (themePicker.error) return void (waited = true)
		const timer = setTimeout(() => (waited = true), BUSY_DELAY_MS)
		return () => clearTimeout(timer)
	})
	const shown = $derived(open && (!!Picker || waited))
	let content = $state<HTMLElement | null>(null)
	/** Typed in the wait's search before the picker arrived: handed to the picker's own search, caret and all. */
	let typed = $state('')
	let caret = $state<WaitCaret | null>(null)
	/** An input method composing in the wait's search: the picker takes over once the composition ends. */
	let composing = $state(false)
	const Drawn = $derived(composing ? undefined : Picker)
	const handedOver = () => {
		typed = ''
		caret = null
	}
	$effect(() => {
		if (!open) typed = ''
		else if (Drawn) untrack((): void => void handOver(content, typed, caret).then(handedOver))
	})
	const focusLook = () => focusSettingRow(settingRowToFocus(content?.querySelector('.parasol-theme-look-body')))
	/** Opened on the look before its code was in: its first setting takes the keyboard once it arrives. */
	let lookOnArrival = false
	/** Opened on the look (the palette's Customize look): the keyboard starts on its first setting, not Back. */
	function onOpenAutoFocus(e: Event) {
		if (page !== 'look') return
		if (!Drawn) {
			lookOnArrival = true
			return
		}
		e.preventDefault()
		focusLook()
	}
	$effect(() => {
		if (!Drawn || !lookOnArrival) return
		lookOnArrival = false
		if (untrack(() => open && page === 'look')) void tick().then(focusLook)
	})
	/** Esc while the Look page waits goes back to the themes, as on the picker's own Look page. */
	function onEscapeKeydown(e: KeyboardEvent) {
		if (Drawn || page !== 'look') return
		e.preventDefault()
		page = 'themes'
	}
</script>

<Popover.Root bind:open={() => shown, (next) => (open = next)}>
	<Popover.Trigger>
		{#snippet child({ props })}
			{@const own = { ...props, ...intent }}
			{#if trigger}{@render trigger(own)}{:else}
				<Button {...own} variant="ghost" size="sm" data-testid="theme-open"><ParasolIcon name="lucide:palette" class="size-4" />Theme</Button>
			{/if}
		{/snippet}
	</Popover.Trigger>
	<Popover.Content bind:ref={content} {onOpenAutoFocus} {onEscapeKeydown} {side} {align} sideOffset={6} collisionPadding={8} class="flex h-[min(34rem,var(--bits-popover-content-available-height))] w-auto flex-col p-0" data-testid="theme-menu">
		{#if Drawn}
			<Drawn {theme} {look} bind:page class="h-full" onpick={() => (open = false)} />
		{:else}
			<div class="parasol-theme-wait">
				<BrowserWait code={themePicker} bind:typed bind:caret bind:composing delay={0} label="Theme" search={page !== 'look'} data-testid="theme-picker-wait" />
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
