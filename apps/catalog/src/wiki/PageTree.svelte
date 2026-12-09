<!--
  The sidebar's Pages section: the page tree (PageTreeRow), one page menu for every row (right-click
  or ⋯: Open, Add a page inside, Rename), and an Add a page row at the end for a new top-level page.
  In a rail the rows are the kit's flyout tree.
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { pages } from './pages.svelte'
	import PageTreeRow from './PageTreeRow.svelte'
	import { ui } from '../ui.svelte'

	let { ongo, rail = false }: { ongo: () => void; rail?: boolean } = $props()

	pages.load()
	let renaming = $state<string | null>(null)
	let menuFor = $state<string | undefined>()

	// The open page's row stays in sight: opened from a link or a breadcrumb, the sidebar scrolls to it.
	// Only while Pages is the open view: on any other page the sidebar's own active row matters.
	$effect(() => {
		const id = pages.current
		if (pages.status !== 'ready' || ui.view !== 'pages') return
		requestAnimationFrame(() => document.querySelector(`[data-page-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' }))
	})
</script>

<ContextMenu.Root bind:value={() => menuFor, (v) => (menuFor = v as string | undefined)}>
	<SidebarSection label="Pages">
		{#if pages.status === 'ready'}
			{#each pages.children(null) as page (page.id)}
				<PageTreeRow id={page.id} bind:renaming onpick={ongo} />
			{/each}
			{#if !rail}
				<SidebarItem icon="lucide:plus" label="Add a page" onclick={() => (pages.add(null), ongo())} data-testid="page-add" />
			{/if}
		{:else}
			<SidebarItem icon="lucide:book-open" label="Art Library" active={ui.view === 'pages' && pages.current === 'wiki'} onclick={ongo} />
		{/if}
	</SidebarSection>
	<ContextMenu.Content class="min-w-52" data-testid="page-menu">
		<ContextMenu.Item onSelect={() => menuFor && (pages.go(menuFor), ongo())}><ParasolIcon name="lucide:file-text" />Open</ContextMenu.Item>
		<ContextMenu.Item onSelect={() => menuFor && (pages.add(menuFor), ongo())}><ParasolIcon name="lucide:plus" />Add a page inside</ContextMenu.Item>
		<ContextMenu.Item onSelect={() => menuFor && (renaming = menuFor)} data-testid="page-menu-rename"><ParasolIcon name="lucide:pencil" />Rename</ContextMenu.Item>
	</ContextMenu.Content>
</ContextMenu.Root>
