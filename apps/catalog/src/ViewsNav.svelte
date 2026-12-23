<!--
  The sidebar's Data views section: examples of data views, each a row with its saved views nested
  under it. Editable is the kit's feature list, every value typed in place, with New view (pick a
  layout) and a menu for the open view and the sample data; Collection is read-only data whose rows
  take actions instead (pages/Collection.svelte). In a rail only the views' icons show.
-->
<script lang="ts">
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import { SidebarItem, SidebarSection, shellTooltip } from '@parasolui/ui/desktop'
	import { deleteView, LAYOUTS, layoutOf, quiet, quietIcon } from '@parasolui/views'
	import { toaster } from './toaster'
	import { ui } from './ui.svelte'
	import { views } from './views.svelte'
	import { collection } from './museum.svelte'

	let { ongo, rail = false }: { ongo: (page?: 'views' | 'collection') => void; rail?: boolean } = $props()

	const here = $derived(ui.view === 'views')
	const view = $derived(views.view)
	/** The view whose name is being typed in place. */
	let renaming = $state<string | null>(null)
	function rename(name: string) {
		const v = views.all.find((x) => x.id === renaming)
		renaming = null
		if (v && name) v.name = name
	}
	/** `focus`: a sidebar row was pressed, so the view takes focus (not after a menu, which puts focus back on its button). */
	function go(id: string, focus = false) {
		views.current = id
		if (focus) ui.focusView = true
		ongo()
	}
	function goCollection(id: string) {
		collection.views.current = id
		ui.focusView = true
		ongo('collection')
	}
</script>

<SidebarSection label="Data views">
	<SidebarItem icon="lucide:pencil-line" label="Editable" bind:expanded={() => ui.expanded('data-editable'), (on) => ui.setExpanded('data-editable', on)}>
	{#each views.all as v (v.id)}
		{#if renaming === v.id && !rail}
			<li>
				<InlineEdit editing value={v.name} label="Name of {v.name}" placeholder="Name" fieldClass="m-0 h-7 w-full px-2 py-0" oncommit={rename} oncancel={() => (renaming = null)} data-testid="view-name" />
			</li>
		{:else}
			<SidebarItem icon={layoutOf(v.kind).icon} label={v.name} active={here && v.id === view.id} onclick={() => go(v.id, true)} />
		{/if}
	{/each}
	{#if !rail}
		<li class="views-foot">
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="ghost" size="sm" class={quiet} data-testid="new-view"><ParasolIcon name="lucide:plus" class="size-4" />New view</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="start" class="min-w-48">
					{#each LAYOUTS as l (l.id)}
						<DropdownMenu.Item onSelect={() => go(views.add(l.id).id)} onpointerenter={l.preload} onfocus={l.preload}><ParasolIcon name={l.icon} />{l.label}</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="ghost" size="icon-sm" class={quietIcon} aria-label="Views menu" data-testid="views-menu" {@attach shellTooltip('This view and the sample data')}><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<!-- Rename puts the caret in the view's name: the menu doesn't take the focus back to its button. -->
				<DropdownMenu.Content align="end" class="min-w-56" onCloseAutoFocus={(e) => renaming && e.preventDefault()}>
					<DropdownMenu.Item onSelect={() => (ongo(), (renaming = view.id))} data-testid="view-rename"><ParasolIcon name="lucide:pencil" /><DropdownMenu.ItemText before="Rename “" text={view.name} after="”" /></DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => (views.duplicate(view), ongo())}><ParasolIcon name="lucide:copy" /><DropdownMenu.ItemText before="Duplicate “" text={view.name} after="”" /></DropdownMenu.Item>
					<DropdownMenu.Item variant="destructive" disabled={views.all.length < 2} onSelect={() => deleteView(views, view, toaster, true)}><ParasolIcon name="lucide:trash-2" /><DropdownMenu.ItemText before="Delete “" text={view.name} after="”" /></DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item onSelect={() => views.outsideChange()} data-testid="outside-change"><ParasolIcon name="lucide:file-pen" />Change a row from outside</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => views.resetSample()}><ParasolIcon name="lucide:rotate-ccw" />Reset the sample data</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => views.resetViews()}><ParasolIcon name="lucide:rotate-ccw" />Reset the views</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</li>
	{/if}
	</SidebarItem>
	<SidebarItem icon="lucide:frame" label="Collection" bind:expanded={() => ui.expanded('data-collection'), (on) => ui.setExpanded('data-collection', on)}>
		{#each collection.views.all as v (v.id)}
			<SidebarItem icon={layoutOf(v.kind).icon} label={v.name} active={ui.view === 'collection' && v.id === collection.views.current} onclick={() => goCollection(v.id)} />
		{/each}
	</SidebarItem>
</SidebarSection>

<style>
	.views-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-1);
		/* A finger's target on a phone (DesktopShell). */
		& > :global(button) {
			min-width: var(--parasol-finger, 0px);
			min-height: var(--parasol-finger, 0px);
		}
	}
</style>
