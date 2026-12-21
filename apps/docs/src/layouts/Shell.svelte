<!--
  The window the layouts with lists share: the sidebar, its Theme menu, and the main area each layout
  fills. Under 560px it shows one screen at a time, the sidebar first (`stack`).
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import { DesktopShell, Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { theme } from './theme'

	let { page = $bindable('all'), children }: { page?: string; children: Snippet } = $props()
	const PAGES = [
		{ id: 'all', title: 'All notes', icon: 'lucide:file-text' },
		{ id: 'garden', title: 'Garden', icon: 'lucide:folder' },
		{ id: 'kitchen', title: 'Kitchen', icon: 'lucide:folder' },
		{ id: 'travel', title: 'Travel', icon: 'lucide:folder' },
	] as const
	let narrow = $state(false)
</script>

<!-- #region shell -->
<DesktopShell fill="window" stack bind:narrow>
	{#snippet sidebar()}
		<Sidebar title="Notebook" id="notebook-sidebar" collapse="hidden">
			<SidebarSection>
				{#each PAGES as p (p.id)}
					<SidebarItem icon={p.icon} label={p.title} active={p.id === page} onclick={() => (page = p.id)} />
				{/each}
			</SidebarSection>
			{#snippet footer()}
				<ThemeMenu {theme} side={narrow ? 'top' : 'right'} align={narrow ? 'start' : 'end'}>
					{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" push={false} />{/snippet}
				</ThemeMenu>
			{/snippet}
		</Sidebar>
	{/snippet}
	<main class="flex min-h-0 min-w-0 flex-1 flex-col">{@render children()}</main>
</DesktopShell>
<!-- #endregion -->
