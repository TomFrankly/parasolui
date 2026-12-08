<!--
  The catalog's Settings (⌘,): Appearance (the theme, and the catalog's look, one look for the
  whole app on every theme), Keyboard shortcuts (rebindable, ShortcutSettings) and Tips. The look is customized in the sidebar's
  Theme menu, beside the app, so Customize… closes Settings and opens that menu on its Look page
  (on a phone, with no such menu, the rows show here).
-->
<script lang="ts">
	import { SettingsDialog, ShortcutSettings, TipList } from '@parasolui/ui/desktop'
	import { AppearanceSettings } from '@parasolui/ui/appearance-settings'
	import { viewport } from '@parasolui/ui/viewport.svelte'
	import { look } from './look.svelte'
	import { theme } from './theme.svelte'
	import { actions, settingsPages as pages, tips, ui } from './ui.svelte'

	function customizeLook() {
		ui.settings = false
		ui.themePage = 'look'
		ui.themeMenu = true
	}
</script>

<SettingsDialog bind:open={ui.settings} bind:page={ui.settingsPage} {pages}>
	{#snippet content(page)}
		{#if page.id === 'appearance'}
			<!-- A phone has no sidebar Theme menu: the look's rows stay here. -->
			<AppearanceSettings {theme} {look} oncustomize={viewport.phone ? undefined : customizeLook} bind:collapse={() => (viewport.phone ? undefined : ui.sidebarCollapse), (v) => v && (ui.sidebarCollapse = v)} />
		{:else if page.id === 'shortcuts'}
			<ShortcutSettings {actions} />
		{:else if page.id === 'tips'}
			<TipList {tips} />
		{/if}
	{/snippet}
</SettingsDialog>
