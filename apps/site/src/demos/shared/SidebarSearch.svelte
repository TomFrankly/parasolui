<!--
  Search at the top of a demo's sidebar: the first row, open or as a rail of icons. It opens the
  command palette (⌘K). On a phone, Search is the shell's search field or the tab bar's instead.

    <SidebarSection><SidebarSearch onsearch={search} text="Search commands and notes" testid="notes" /></SidebarSection>
-->
<script lang="ts">
	import { bindingKeys, hostPlatform } from '@parasolui/ui/actions'
	import { SidebarItem } from '@parasolui/ui/desktop'

	let {
		onsearch,
		text = 'Search commands',
		testid,
	}: {
		/** Opens the command palette (the demo's `app.palette`, ⌘K). */
		onsearch: () => void
		/** The tooltip, before the shortcut: what the palette finds. */
		text?: string
		/** The start of the row's test id (`notes` gives `notes-search`). */
		testid: string
	} = $props()
	const keys = bindingKeys('Mod+K', hostPlatform() === 'mac')
</script>

<SidebarItem icon="lucide:search" label="Search" title={{ text, keys }} push={false} onclick={onsearch} data-testid="{testid}-search" />
