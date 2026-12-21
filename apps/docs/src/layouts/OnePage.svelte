<!-- The sidebar and one page: the sidebar's rows are the pages, and the main area is the one that's open. -->
<script lang="ts">
	import { BarButton, DesktopShell, PageHeader, Sidebar, SidebarDrawer, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import PageEditor from '@parasolui/editor/page-editor'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { viewport } from '@parasolui/ui/viewport'
	import { source } from './notes'
	import { theme } from './theme'

	const titleOf = (id: string) => String(source.cell(id, 'title').value)
	let current = $state('n1')
	// #region state
	let mode = $state<'open' | 'rail' | 'hidden'>('open')
	let drawerOpen = $state(false)
	const phone = $derived(viewport.phone)
	// #endregion
</script>

<!-- #region nav -->
{#snippet nav()}
	<SidebarSection>
		{#each source.rows as id (id)}
			<SidebarItem icon="lucide:file-text" label={titleOf(id)} active={id === current} onclick={() => ((current = id), (drawerOpen = false))} />
		{/each}
	</SidebarSection>
{/snippet}
<!-- #endregion -->

<!-- #region foot -->
{#snippet foot()}
	<ThemeMenu {theme} side={phone ? 'top' : 'right'} align={phone ? 'start' : 'end'}>
		{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
	</ThemeMenu>
{/snippet}
<!-- #endregion -->

<!-- #region window -->
<DesktopShell fill="window">
	{#snippet sidebar()}
		{#if phone}
			<SidebarDrawer bind:open={drawerOpen} title="Notebook" footer={foot}>{@render nav()}</SidebarDrawer>
		{:else}
			<Sidebar title="Notebook" id="notebook-sidebar" bind:mode footer={foot}>{@render nav()}</Sidebar>
		{/if}
	{/snippet}
	<main class="flex min-h-0 min-w-0 flex-1 flex-col">
		<PageHeader title={titleOf(current)} sidebarToggle onmenu={phone ? () => (drawerOpen = true) : undefined}>
			{#snippet actions()}
				<BarButton icon="lucide:copy" label="Copy link" short="Copy" />
				<BarButton icon="lucide:share" label="Share" variant="default" primary />
			{/snippet}
		</PageHeader>
		<div class="min-h-0 flex-1 overflow-y-auto">
			<div class="mx-auto max-w-2xl px-6 py-8">
				{#key current}
					<PageEditor id={current} initialDoc={source.body(current)} label={titleOf(current)} onchange={(doc, id) => source.setBody(id, doc)} />
				{/key}
			</div>
		</div>
	</main>
</DesktopShell>
<!-- #endregion -->
