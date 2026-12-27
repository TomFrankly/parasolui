<!--
  A demo's Settings (⌘,): the kit's SettingsDialog with the demo's own pages (`page` draws them),
  then Appearance, the kit's AppearanceSettings over the site's theme and the demos' look. Beside a
  sidebar, the look's Customize… opens the Theme menu on its Options, next to the demo, so each
  change shows as it's made; on a phone the look's rows are on the page.

    <DemoSettings {chrome} {phone}>
      {#snippet page(p)}{#if p.id === 'general'}…{/if}{/snippet}
    </DemoSettings>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { SettingsDialog, type SettingsPage } from '@parasolui/ui/desktop'
	import { AppearanceSettings } from '@parasolui/ui/appearance-settings'
	import { look, theme } from './appearance.svelte'
	import { APPEARANCE_PAGE, type DemoChrome } from './chrome.svelte'

	let {
		chrome,
		phone,
		page,
	}: {
		chrome: DemoChrome
		/** A phone has no Theme menu beside it: the look's rows are on the Appearance page. */
		phone: boolean
		/** The demo's own pages (every page in `chrome.pages` but Appearance). */
		page?: Snippet<[SettingsPage]>
	} = $props()
</script>

<SettingsDialog bind:open={chrome.settingsOpen} bind:page={chrome.settingsPage} pages={chrome.pages}>
	{#snippet content(p)}
		{#if p.id === APPEARANCE_PAGE.id}
			<AppearanceSettings {theme} {look} oncustomize={phone ? undefined : () => chrome.customizeLook()} />
		{:else}
			{@render page?.(p)}
		{/if}
	{/snippet}
</SettingsDialog>
