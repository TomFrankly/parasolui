<!--
  The Pages section: a Notion-style page from the sample wiki (wiki/), showing off the page editor.
  It opens in the same page shell as a data view's row (@parasolui/views PageShell): a bar with the page's
  breadcrumbs and its ⋯ menu; then the page: its cover (changed, repositioned and resized in place),
  its icon (Add icon, or a click on it, opens the IconPicker, the catalog's artworks included), its title
  (typed in place) and its text (PageEditor), where the pages inside it are
  page blocks (`/page` makes one; the tree is the pages service). Edits, covers and cover heights
  are kept in this browser.
  `@` in a page finds other pages; a page chip opens its page.
-->
<script lang="ts">
	import { onDestroy } from 'svelte'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { TableOfContentsMenu } from '@parasolui/ui/table-of-contents'
	import { EmptyState, MenuButton, SidebarToggle, shellTooltip } from '@parasolui/ui/desktop'
	import { iconSources } from '@parasolui/ui/icon-value'
	import PageEditor from '@parasolui/editor/PageEditor.svelte'
	import PageShell from '@parasolui/views/page/PageShell.svelte'
	import { setMentionSource } from '@parasolui/editor'
	import { pages } from '../wiki/pages.svelte'
	import Breadcrumbs from '../wiki/Breadcrumbs.svelte'
	import { toaster } from '../toaster'

	let { onmenu }: { onmenu?: () => void } = $props()

	pages.load()
	const id = $derived(pages.current)
	const node = $derived(pages.page)
	// The app's icon sources, the museum's artworks and pixel art among them (main.ts).
	const icons = iconSources()
	const lucideName = (icon: unknown) => (typeof icon === 'string' && icon.startsWith('lucide:') ? icon : 'lucide:file-text')

	// `@` finds pages by title through the tree's pages service; a page's chip opens it. Set again
	// once the tree is in, so chips drawn before it get their names.
	const PREFIX = 'page:'
	$effect(() => {
		void pages.status
		const svc = pages.service
		setMentionSource({
			search: (q) => svc.search(q).map((p) => ({ id: PREFIX + p.id, label: p.title || 'Untitled', group: 'Page', icon: lucideName(p.icon), hint: svc.path(p.id).at(-2)?.title })),
			get: (m) => {
				const p = m.startsWith(PREFIX) ? svc.get(m.slice(PREFIX.length)) : null
				return p && !p.trashed ? { label: p.title || 'Untitled', icon: 'lucide:file-text' } : null
			},
			open: (m) => m.startsWith(PREFIX) && svc.open!(m.slice(PREFIX.length)),
		})
	})
	onDestroy(() => setMentionSource({ search: () => [], get: () => null }))

	function reset() {
		pages.reset()
		toaster.success('Reset the sample pages')
	}
</script>

<!-- The page shell data view pages open in (PageShell): the same bar, cover (resized and
     repositioned in place), icon, title and column; this fills the bar and puts the editor (with the
     pages inside this one as page blocks) under the title. -->
<PageShell
	full
	cover={node ? pages.cover(node.id) : null}
	coverEditable={!!node}
	oncover={(p) => node && pages.setCover(node.id, p)}
	coverHeight={node ? pages.coverHeight(node.id) : undefined}
	oncoverheight={(h) => node && pages.setCoverHeight(node.id, h)}
	icon={node?.icon}
	onicon={node ? (i) => pages.setIcon(node.id, i) : undefined}
	iconSources={icons}
	title={node?.title ?? ''}
	ontitleinput={(e) => node && pages.rename(node.id, e.currentTarget.value)}
	empty={node ? undefined : missing}
	label={node ? `${node.title || 'Untitled'} page` : 'Page'}
	data-testid="pages"
>
	{#snippet bar()}
		<SidebarToggle />
		{#if onmenu}<MenuButton onclick={onmenu} />{/if}
		{#if node}<Breadcrumbs id={node.id} showIcons />{:else}<span class="pg-spacer"></span>{/if}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="Page menu" data-testid="pages-menu" {@attach shellTooltip('Page menu')}><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-56">
				{#if node}
					<DropdownMenu.Item onSelect={() => pages.add(node.id)}><ParasolIcon name="lucide:plus" />Add a page inside</DropdownMenu.Item>
				{/if}
				<TableOfContentsMenu />
				<DropdownMenu.Separator />
				<DropdownMenu.Item onSelect={reset} data-testid="pages-reset"><ParasolIcon name="lucide:rotate-ccw" />Reset sample pages</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/snippet}

	{#if node}
		{#key `${node.id}:${pages.rev}`}
			<div class="pg-body">
				<PageEditor id={node.id} doc={pages.doc(node.id)} label="{node.title || 'Untitled'} page" services={{ pages: pages.service }} onchange={(d, row) => pages.setDoc(row, d)} />
			</div>
		{/key}
	{/if}
</PageShell>

{#snippet missing()}
	{#if pages.status === 'missing'}
		<EmptyState icon="lucide:database" title="The museum data isn’t on this computer" description="Run apps/catalog/scripts/museum/fetch.mjs, then build-media.mjs and build-data.mjs beside it: they put The Met’s open-access works in apps/catalog/.data/museum. MUSEUM_DIR points the dev server at another copy." />
	{:else if pages.status === 'ready'}
		<EmptyState icon="lucide:file-text" title="This page isn’t here" description="It may have been reset. Pick a page in the sidebar." />
	{/if}
{/snippet}

<style>
	.pg-spacer {
		flex: 1;
	}
	.pg-body {
		min-height: calc(var(--parasol-space-12) * 2);
	}
</style>
