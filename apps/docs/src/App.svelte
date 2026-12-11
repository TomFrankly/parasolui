<!--
  The docs' page, laid out as a website: the site's header (Home, Docs, Catalog, GitHub, Theme), the
  nav down the left (a Sheet on a phone), the page, and "On this page" on the right. The kit's
  DesktopShell still holds it, for the skip link, tooltips and the popup layer. The prerender draws it with the page's HTML, and the browser
  hydrates it. On the dev server, Edit turns the page into the kit's PageEditor (edit/EditPage.svelte),
  which a build doesn't carry.
-->
<script lang="ts">
	import { onMount, type Component } from 'svelte'
	import { DesktopShell, BarButton } from '@parasolui/ui/desktop'
	import * as Sheet from '@parasolui/ui/sheet'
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
	import OnThisPage from './OnThisPage.svelte'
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
	const section = $derived(nav.sections.find((s) => s.pages.some((p) => p.id === page.id)))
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
	let drawerOpen = $state(false)
	// Wide enough for the "On this page" column (app.css draws it from 72rem); narrower gets the kit's rail.
	let wide = $state(true)
	onMount(() => {
		const query = matchMedia('(width >= 72rem)')
		const read = () => (wide = query.matches)
		read()
		query.addEventListener('change', read)
		return () => query.removeEventListener('change', read)
	})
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
	<nav class="docs-nav-list" aria-label="Docs">
		{#each nav.sections as s (s.title)}
			<p class="docs-nav-head">{s.title}</p>
			<ul>
				{#each s.pages as p (p.id)}
					<!-- link-ok: the docs' own nav (virtual:docs), not outside values -->
					<li><a href={p.href} aria-current={p.id === page.id ? 'page' : undefined} onclick={after}>{p.title}</a></li>
				{/each}
			</ul>
		{/each}
	</nav>
{/snippet}

{#snippet siteLinks()}
	<!-- link-ok: site.* are the docs' own addresses, from the build's config (virtual:docs) -->
	<a class="docs-top-link" href={site.base} aria-current="true">Docs</a>
	{#if site.catalogUrl}<a class="docs-top-link" href={site.catalogUrl}>Catalog</a>{/if}
	<a class="docs-top-link" href={site.repoUrl}>GitHub</a>
{/snippet}

<DesktopShell fill="window">
	{#snippet overlay()}
		<Toaster {toaster} />
	{/snippet}
	<div class="docs-scroll" bind:this={scroller}>
		<header class="docs-top">
			{#if phone}<BarButton icon="lucide:menu" label="Pages" labels="hide" onclick={() => (drawerOpen = true)} />{/if}
			<!-- link-ok: the site's home, from the build's config (virtual:docs) -->
			<a class="docs-brand" href={site.homeUrl}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 18 0Z" /><path d="M12 3v1M12 12v7a2 2 0 0 0 4 0" /><path d="M8 12a4 9 0 0 1 4-8 4 9 0 0 1 4 8" /></svg>
				<span>Parasol UI</span>
			</a>
			<span class="docs-top-gap"></span>
			{#if !phone}{@render siteLinks()}{/if}
			<ThemeMenu {theme} bind:open={themeOpen} side="bottom" align="end">
				{#snippet trigger(props)}<BarButton {...props} icon="lucide:palette" label="Theme" labels="hide" />{/snippet}
			</ThemeMenu>
		</header>
		{#if phone}
			<Sheet.Root bind:open={drawerOpen}>
				<Sheet.Content side="left">
					<Sheet.Header><Sheet.Title>Parasol UI docs</Sheet.Title></Sheet.Header>
					<Sheet.Body>
						<div class="docs-sheet-links">{@render siteLinks()}</div>
						{@render navList(() => (drawerOpen = false))}
					</Sheet.Body>
				</Sheet.Content>
			</Sheet.Root>
		{/if}
		<div class="docs-layout" data-phone={phone || undefined}>
			{#if !phone}<aside class="docs-side">{@render navList()}</aside>{/if}
			<main class="docs-main">
				<div class="docs-head">
					<!-- link-ok: the docs' own base, from the build's config -->
					<nav class="docs-crumbs" aria-label="Breadcrumb">
						<a href={site.base}>Docs</a>
						{#if section}<span aria-hidden="true">/</span><span>{section.title}</span>{/if}
					</nav>
					{#if import.meta.env.DEV && page.file && !editing}
						<BarButton icon="lucide:pencil" label="Edit" labels={phone ? 'hide' : undefined} onclick={startEditing} data-testid="docs-edit" />
					{/if}
					{#if !editing}
						<BarButton icon="lucide:copy" label="Copy page" short="Copy" labels={phone ? 'hide' : undefined} onclick={copyPage} data-testid="docs-copy" />
					{/if}
				</div>
				{#if import.meta.env.DEV && editing && EditPage}
					<EditPage
						{page}
						onclose={(saved) => {
							page = saved
							editing = false
						}}
					/>
				{:else}
					<article class="docs-article" bind:this={article} data-page={page.id}>
						<h1 class="docs-title" data-toc-skip>{page.meta.title}</h1>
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
				{/if}
			</main>
			<aside class="docs-toc">
				{#if !editing}<OnThisPage headings={rendered.headings} {scroller} />{/if}
			</aside>
			{#if mounted && !editing && !phone && !wide && rendered.headings.length > 2}
				<PageTableOfContents root={article} {scroller} side="right" label="On this page" />
			{/if}
		</div>
	</div>
</DesktopShell>
