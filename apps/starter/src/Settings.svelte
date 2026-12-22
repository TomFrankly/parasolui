<!--
  The app's Settings (⌘,, or Settings at the foot of the sidebar): the kit's SettingsDialog, a list
  of pages beside the open one. Appearance is the kit's AppearanceSettings: the theme (System,
  Light, Dark and the rest) as a dropdown, and the look on top of it. App.svelte loads this file when
  Settings is wanted. Add a page to SETTINGS_PAGES (settings-pages.ts) and draw it in `content`, as a column of SettingRows (@parasolui/ui/desktop).
-->
<script lang="ts">
	import { SettingsDialog } from '@parasolui/ui/desktop'
	import { AppearanceSettings } from '@parasolui/ui/appearance-settings'
	import type { ThemeState } from '@parasolui/ui/theme'
	import type { LookState } from '@parasolui/ui/look'
	import { SETTINGS_PAGES } from './settings-pages'

	let {
		open = $bindable(false),
		page = $bindable(null),
		theme,
		look,
		oncustomize,
	}: {
		open?: boolean
		/** The page shown, by id; null opens on the first. */
		page?: string | null
		theme: ThemeState
		look: LookState
		/** Customize the look beside the app (the sidebar's Theme menu); left out, its rows show here. */
		oncustomize?: () => void
	} = $props()
</script>

<SettingsDialog bind:open bind:page pages={SETTINGS_PAGES}>
	{#snippet content(p)}
		{#if p.id === 'appearance'}
			<AppearanceSettings {theme} {look} {oncustomize} />
		{/if}
	{/snippet}
</SettingsDialog>
