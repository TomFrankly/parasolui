<!-- Rule 84: the sidebar row says "Theme" and opens the kit's ThemePicker; the theme in use shows as the chosen card inside. -->
<script lang="ts">
	import { Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { theme } from '../../theme.svelte'
	import Compare from '../../example/Compare.svelte'
	import NamedForTheme from './84.dont.svelte'
</script>

<Compare dontNote="The row is labeled with the theme in use, so it never says what it does." okNote="The row says “Theme” and opens the picker; the theme in use shows as the chosen card inside.">
	{#snippet dont()}<NamedForTheme />{/snippet}
	{#snippet ok()}
		<div class="h-40 w-60 overflow-hidden rounded-lg border border-border">
			<Sidebar title="Notes">
				<SidebarSection>
					<SidebarItem icon="lucide:file-text" label="All notes" active />
				</SidebarSection>
				{#snippet footer()}
					<SidebarSection>
						<ThemeMenu {theme} side="right" align="end">
							{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
						</ThemeMenu>
					</SidebarSection>
				{/snippet}
			</Sidebar>
		</div>
	{/snippet}
</Compare>
