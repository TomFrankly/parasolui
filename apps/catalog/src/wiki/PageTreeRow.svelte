<!--
  One page in the sidebar's page tree, with the pages inside it nested under it (the kit's nested
  SidebarItem, as Notion's sidebar). Pointed at, it shows + (Add a page inside) and ⋯ (the page
  menu, the tree's one ContextMenu: PageTree.svelte). The row shows the page's own icon (a book's
  plate), else the page glyph. The pages inside are read only while the row is open, so the tree
  loads a level when it's shown; until then the store says whether there are any (the chevron).
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Button } from '@parasolui/ui/button'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { InlineEdit } from '@parasolui/ui/inline-edit'
	import { SidebarItem, shellTooltip } from '@parasolui/ui/desktop'
	import { iconOf } from '@parasolui/ui/icon-value'
	import { pages } from './pages.svelte'
	import Self from './PageTreeRow.svelte'
	import { ui } from '../ui.svelte'

	let { id, renaming = $bindable(), onpick }: { id: string; renaming: string | null; onpick: () => void } = $props()

	const node = $derived(pages.get(id))
	const parent = $derived(pages.hasChildren(id))
	const label = $derived(node?.title || 'Untitled')

	function rename(title: string) {
		renaming = null
		pages.rename(id, title)
	}
</script>

{#snippet inside()}
	{#each pages.children(id) as kid (kid.id)}
		<Self id={kid.id} bind:renaming {onpick} />
	{/each}
{/snippet}

{#if node}
	{#if renaming === id}
		<li>
			<InlineEdit editing value={node.title} label="Name of {label}" placeholder="Untitled" fieldClass="m-0 h-7 w-full px-2 py-0" oncommit={rename} oncancel={() => (renaming = null)} data-testid="page-rename" />
		</li>
	{:else}
		<ContextMenu.Trigger value={id}>
			{#snippet child({ props })}
				<SidebarItem
					{...props}
					icon={iconOf(node.icon) ?? 'lucide:file-text'}
					{label}
					active={ui.view === 'pages' && pages.current === id}
					onclick={() => (pages.go(id), onpick())}
					bind:expanded={() => pages.isOpen(id), (on) => pages.setOpen(id, on)}
					children={parent ? inside : undefined}
					data-page-row={id}
				>
					{#snippet menu()}
						<span class="row-tools">
							<Button variant="ghost" size="icon-xs" class="text-subtle-foreground" aria-label="Add a page inside" onclick={() => (pages.add(id), onpick())} data-testid="page-add-inside" {@attach shellTooltip('Add a page inside')}><ParasolIcon name="lucide:plus" /></Button>
							<ContextMenu.Grip label="Page menu" icon="lucide:ellipsis" value={id} />
						</span>
					{/snippet}
				</SidebarItem>
			{/snippet}
		</ContextMenu.Trigger>
	{/if}
{/if}

<style>
	.row-tools {
		display: inline-flex;
		align-items: center;
		gap: 1px;
	}
</style>
