<!--
  The docs' window: the kit's DesktopShell with the nav in a Sidebar (a SidebarDrawer on a phone),
  and the page in the main area. The prerender draws it with the page's HTML, and the browser
  hydrates it. On the dev server, Edit turns the page into the kit's PageEditor (edit/EditPage.svelte),
  which a build doesn't carry.
-->
<script lang="ts">
	import { onMount, type Component } from 'svelte'
	import { DesktopShell, Sidebar, SidebarDrawer, SidebarItem, SidebarSection, PageHeader, BarButton } from '@parasolui/ui/desktop'
	import { Toaster } from '@parasolui/ui/toast'
	import { createTheme } from '@parasolui/ui/theme'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { PageTableOfContents } from '@parasolui/ui/table-of-contents'
	import { viewport } from '@parasolui/ui/viewport'
	import type { DocsPage } from 'virtual:docs'
	import { nav, site } from 'virtual:docs'
	import { renderPage } from './markdown'
	import { mountExamples } from './examples'
	import { toaster } from './toaster'
	import { THEME } from './theme-options'

	let { page: first }: { page: DocsPage } = $props()

	const theme = createTheme(THEME)
	// svelte-ignore state_referenced_locally
	let page = $state(first)
	let editing = $state(false)
	let mounted = $state(false)
	onMount(() => (mounted = true))

	const all = nav.sections.flatMap((s) => s.pages)
	const at = $derived(all.findIndex((p) => p.id === page.id))
	const prev = $derived(at > 0 ? all[at - 1] : null)
	const next = $derived(at >= 0 && at < all.length - 1 ? all[at + 1] : null)

	const rendered = $derived(
		renderPage({
			page,
			link: (href) => page.links[href] ?? href,
			image: (src) => {
				const m = /^(?:\.\.\/)+(images\/.+)$/.exec(src)
				return m ? `${site.base}${m[1]}` : src
			},
			sourceLines: import.meta.env.DEV,
		}),
	)

	const phone = $derived(mounted && viewport.size === 'phone')
	let mode = $state<'open' | 'rail' | 'hidden'>('open')
	let drawerOpen = $state(false)
	let themeOpen = $state(false)
	let scroller = $state<HTMLElement | null>(null)
	let article = $state<HTMLElement | null>(null)

	// The catalog's examples are islands in the page's HTML: mounted once it's drawn, again after each change.
	$effect(() => {
		void rendered
		if (!article || editing) return
		return mountExamples(article, page.examples)
	})

	/** Copy page: the page's Markdown, with each `::file` and `::example` as its code, for an agent or a chat. */
	async function copyPage() {
		await navigator.clipboard.writeText(page.markdown)
		toaster.success('Page copied as Markdown')
	}

	// The dev server's edit mode and live reload; `import.meta.env.DEV` is false in a build, so none of it is bundled.
	let EditPage = $state<Component<{ page: DocsPage; onclose: (page: DocsPage) => void }> | null>(null)
	async function startEditing() {
		if (!import.meta.env.DEV) return
		EditPage ??= (await import('./edit/EditPage.svelte')).default
		editing = true
	}
	if (import.meta.env.DEV && import.meta.hot) {
		// A change to this page's file (an agent's edit, a save in another tab) shows at once; while editing, EditPage takes it.
		import.meta.hot.on('docs:changed', async ({ id }: { id: string }) => {
			if (id !== page.id || editing) return
			const res = await fetch(`${site.base}__docs/page?id=${encodeURIComponent(id)}`)
			if (res.ok) page = await res.json()
		})
		import.meta.hot.on('docs:nav', () => {
			if (!editing) location.reload()
		})
	}
	onMount(() => {
		if (!import.meta.env.DEV) return
		if (new URLSearchParams(location.search).has('edit')) void startEditing()
		// Markup mode, for notes on a page to hand to an agent; dev only, like edit mode.
		const off = import('@parasolui/markup').then((m) => m.mountMarkup({ app: 'Parasol UI docs', storageKey: 'parasol-docs:markup' }))
		return () => void off.then((stop) => stop())
	})
</script>

<svelte:head>
	<title>{page.meta.title} · Parasol UI docs</title>
	{#if page.meta.summary}<meta name="description" content={page.meta.summary} />{/if}
</svelte:head>

{#snippet navList(after?: () => void)}
	{#each nav.sections as section (section.title)}
		<SidebarSection label={section.title}>
			{#each section.pages as p (p.id)}
				<SidebarItem label={p.title} href={p.href} active={p.id === page.id} onclick={after} />
			{/each}
		</SidebarSection>
	{/each}
{/snippet}

{#snippet foot()}
	<SidebarSection>
		<SidebarItem icon="lucide:house" label="Home" href={site.homeUrl} />
		{#if site.catalogUrl}<SidebarItem icon="lucide:layout-grid" label="Catalog" href={site.catalogUrl} />{/if}
		<SidebarItem icon="lucide:github" label="GitHub" href={site.repoUrl} />
		<ThemeMenu {theme} bind:open={themeOpen} side={phone ? 'top' : 'right'} align={phone ? 'start' : 'end'}>
			{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
		</ThemeMenu>
	</SidebarSection>
{/snippet}

<DesktopShell fill="window">
	{#snippet sidebar()}
		{#if phone}
			<SidebarDrawer bind:open={drawerOpen} title="Parasol UI">
				{@render navList(() => (drawerOpen = false))}
				{#snippet footer()}{@render foot()}{/snippet}
			</SidebarDrawer>
		{:else}
			<Sidebar title="Parasol UI" bind:mode id="docs-nav">
				{@render navList()}
				{#snippet footer()}{@render foot()}{/snippet}
			</Sidebar>
		{/if}
	{/snippet}
	{#snippet overlay()}
		<Toaster {toaster} />
	{/snippet}
	<main class="docs-main">
		<PageHeader title={page.meta.title} onmenu={phone ? () => (drawerOpen = true) : undefined}>
			{#snippet actions()}
				{#if import.meta.env.DEV && page.file && !editing}
					<BarButton icon="lucide:pencil" label="Edit" onclick={startEditing} data-testid="docs-edit" />
				{/if}
				{#if !editing}
					<BarButton icon="lucide:copy" label="Copy page" short="Copy" onclick={copyPage} data-testid="docs-copy" />
				{/if}
			{/snippet}
		</PageHeader>
		{#if import.meta.env.DEV && editing && EditPage}
			<EditPage
				{page}
				onclose={(saved) => {
					page = saved
					editing = false
				}}
			/>
		{:else}
			<div class="docs-frame">
				<div class="docs-scroll" bind:this={scroller}>
				<article class="docs-article max-w-3xl" bind:this={article} data-page={page.id}>
					{#if page.meta.summary}<p class="docs-lead">{page.meta.summary}</p>{/if}
					{#if page.meta.status !== 'ready'}<p class="docs-status" data-status={page.meta.status}>{page.meta.status === 'stub' ? 'Not written yet. Only the dev server shows this page.' : 'A draft. Only the dev server shows this page.'}</p>{/if}
					{#if import.meta.env.DEV}
						{#each page.errors as error (error.line)}<p class="docs-missing">Line {page.bodyLine + error.line - 1}: {error.message}</p>{/each}
					{/if}
					<div class="docs-body">{@html rendered.html}</div>
					{#if prev || next}
						<!-- link-ok: prev and next are pages from the docs' own nav (virtual:docs), not outside values -->
						<nav class="docs-pager" aria-label="Previous and next page">
							{#if prev}<a class="docs-pager-link" rel="prev" href={prev.href}><span>Previous</span>{prev.title}</a>{:else}<span></span>{/if}
							{#if next}<a class="docs-pager-link docs-pager-next" rel="next" href={next.href}><span>Next</span>{next.title}</a>{/if}
						</nav>
					{/if}
					</article>
				</div>
				{#if mounted && rendered.headings.length > 2}
					<PageTableOfContents root={article} {scroller} side="right" label="On this page" />
				{/if}
			</div>
		{/if}
	</main>
</DesktopShell>
