<!--
  Recipe: an app's shell. A Sidebar (a SidebarDrawer on a phone) with Theme at its foot, the page in
  the main area, and the CommandPalette and Toaster in the shell's `overlay`. RECIPES.md quotes it.
-->
<script lang="ts">
	import { ActionRegistry } from '@parasolui/ui/actions'
	import { CommandPalette, DesktopShell, PageHeader, Sidebar, SidebarDrawer, SidebarItem, SidebarSection, type SidebarMode } from '@parasolui/ui/desktop'
	import type { IconName } from '@parasolui/ui/icon'
	import { createTheme, themeAction } from '@parasolui/ui/theme'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { viewport } from '@parasolui/ui/viewport'
	import Inbox from './inbox.svelte'

	const theme = createTheme({ key: 'my-app:theme' })
	const toaster = createToaster()
	const pages: { id: string; label: string; icon: IconName }[] = [
		{ id: 'inbox', label: 'Inbox', icon: 'lucide:mail' },
		{ id: 'archive', label: 'Archive', icon: 'lucide:archive' },
	]
	let page = $state('inbox')
	const current = $derived(pages.find((p) => p.id === page) ?? pages[0])
	let mode = $state<SidebarMode>('open')
	let drawer = $state(false)
	let paletteOpen = $state(false)
	let paletteAt = $state<string | null>(null)
	let themeOpen = $state(false)

	function go(id: string) {
		page = id
		drawer = false
	}

	const actions = new ActionRegistry().register(
		{
			id: 'palette.open',
			label: 'Command bar',
			group: 'View',
			icon: 'lucide:command',
			keys: ['Mod+K'],
			hidden: true,
			run: () => {
				paletteAt = null
				paletteOpen = true
			},
		},
		...pages.map((p) => ({ id: `go.${p.id}`, label: `Go to ${p.label}`, group: 'Go to', icon: p.icon, run: () => go(p.id) })),
		themeAction(theme, () => {
			paletteAt = 'theme.set'
			paletteOpen = true
		}),
	)
</script>

<svelte:window onkeydown={(e) => actions.handleKey(e)} />

<!-- Snippets the Sidebar and the drawer share live at the top level: one inside a component's tag would be that component's prop. -->
{#snippet nav()}
	<SidebarSection label="Mail">
		{#each pages as p (p.id)}
			<SidebarItem icon={p.icon} label={p.label} active={p.id === page} onclick={() => go(p.id)} />
		{/each}
	</SidebarSection>
{/snippet}

{#snippet foot()}
	<SidebarSection>
		<ThemeMenu {theme} bind:open={themeOpen} side={viewport.phone ? 'top' : 'right'} align={viewport.phone ? 'start' : 'end'}>
			{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
		</ThemeMenu>
	</SidebarSection>
{/snippet}

<DesktopShell fill="window">
	{#snippet sidebar()}
		{#if viewport.phone}
			<SidebarDrawer bind:open={drawer} title="My app">
				{@render nav()}
				{#snippet footer()}{@render foot()}{/snippet}
			</SidebarDrawer>
		{:else}
			<Sidebar title="My app" bind:mode>
				{@render nav()}
				{#snippet footer()}{@render foot()}{/snippet}
			</Sidebar>
		{/if}
	{/snippet}

	<PageHeader title={current.label} onmenu={viewport.phone ? () => (drawer = true) : undefined} />
	{#if page === 'inbox'}<Inbox {toaster} />{/if}

	{#snippet overlay()}
		<CommandPalette {actions} bind:open={paletteOpen} bind:at={paletteAt} remember="my-app:palette" />
		<Toaster {toaster} undoKey />
	{/snippet}
</DesktopShell>
