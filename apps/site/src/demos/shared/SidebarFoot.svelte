<!--
  A demo's sidebar foot, as a desktop app's: Settings, Theme (the kit's Theme menu, with the look's
  Options) and the workspace switcher. Search is at the sidebar's top (SidebarSearch). On a phone
  the theme is in Settings › Appearance: a full-width
  home has no room beside it for a popover.

    <Sidebar footer={foot}>…</Sidebar>
    {#snippet foot()}<SidebarFoot {chrome} {phone} testid="notes" workspace={PERSONAL} />{/snippet}
-->
<script lang="ts">
	import { bindingKeys, hostPlatform } from '@parasolui/ui/actions'
	import { SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { look, theme } from './appearance.svelte'
	import type { DemoChrome } from './chrome.svelte'
	import type { Workspace } from './workspace'
	import WorkspaceSwitcher from './WorkspaceSwitcher.svelte'

	let {
		chrome,
		phone,
		testid,
		workspace,
	}: {
		chrome: DemoChrome
		phone: boolean
		/** The start of each row's test id (`notes` gives `notes-settings`, `notes-theme`). */
		testid: string
		workspace: Workspace
	} = $props()
	// The shortcuts every demo gives these commands (`app.settings`), as key caps.
	const mac = hostPlatform() === 'mac'
	const settingsTip = { text: 'Settings', keys: bindingKeys('Mod+,', mac) }
</script>

<SidebarSection>
	<SidebarItem icon="lucide:settings" label="Settings" title={settingsTip} push={false} onclick={() => chrome.openSettings()} data-testid="{testid}-settings" />
	{#if !phone}
		<ThemeMenu {theme} {look} bind:open={chrome.themeOpen} bind:page={chrome.themePage} side="right" align="end">
			{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" data-testid="{testid}-theme" />{/snippet}
		</ThemeMenu>
	{/if}
	<WorkspaceSwitcher {workspace} {testid} />
</SidebarSection>
