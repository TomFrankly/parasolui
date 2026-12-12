<!--
  The docs' page, laid out as a website: the site's header (Home, Docs, Catalog, GitHub, Theme), the
  nav down the left (a full-screen menu on a phone, SiteMenu.svelte), the page, and "On this page" on the right. The kit's
  DesktopShell still holds it, for the skip link, tooltips and the popup layer. The prerender draws it with the page's HTML, and the browser
  hydrates it. On the dev server, Edit turns the page into the kit's PageEditor (edit/EditPage.svelte),
  which a build doesn't carry.
-->
<script lang="ts">
	import { onMount, type Component } from 'svelte'
	import { DesktopShell, BarButton, CommandPalette, confirmShellTip } from '@parasolui/ui/desktop'
	import { setKitHost } from '@parasolui/ui/host'
	import { ActionRegistry, type Item } from '@parasolui/ui/actions'
	import { SplitButton } from '@parasolui/ui/split-button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { ShortcutKeys } from '@parasolui/ui/shortcut-keys'
	import SiteMenu from './SiteMenu.svelte'
	import { Toaster } from '@parasolui/ui/toast'
	import { createTheme, themeAction } from '@parasolui/ui/theme'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { PageTableOfContents } from '@parasolui/ui/table-of-contents'
	import { viewport } from '@parasolui/ui/viewport'
	import type { DocsPage } from 'virtual:docs'
	import { nav, site } from 'virtual:docs'
	import { renderPage } from './markdown'
	import Blocks from './Blocks.svelte'
	import NavTree from './NavTree.svelte'
	import { loadIndex, pageItems, searchDocs, type SearchPage } from './search'
	import { AI_APPS, askIn, pagePrompt } from './ask'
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
	// The phone menu's big rows: the site's places, as the landing page's menu lists them.
	const menuLinks: [string, string, boolean?][] = [['Home', site.homeUrl], ['Docs', site.base, true], ...(site.catalogUrl ? [['Catalog', site.catalogUrl] as [string, string]] : []), ['GitHub', site.repoUrl]]
	$effect(() => {
		if (!phone) drawerOpen = false
	})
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
	/** The page's Markdown file, which a build writes beside it (and the dev server serves). */
	const markdownUrl = () => new URL(`${site.base}${page.id}.md`, location.href).href
	let copyMenu = $state(false)

	/** A heading's link copies the section's address; inline code copies itself. Both say so in green for a moment. */
	function flash(el: Element) {
		el.classList.add('copied')
		setTimeout(() => el.classList.remove('copied'), 1600)
	}
	async function copyText(text: string): Promise<boolean> {
		try {
			await navigator.clipboard.writeText(text)
			return true
		} catch {
			toaster.error("Couldn't copy")
			return false
		}
	}
	// A copy says "Copied" in a tooltip on what was copied (TJF's): inline code, a heading's link,
	// and the kit's Copy buttons (CodeBlock, ContentTable).
	setKitHost({ confirmTooltip: (element, text) => confirmShellTip(element, text) })

	async function pageClick(e: MouseEvent) {
		const target = e.target as Element
		const anchor = target.closest<HTMLAnchorElement>('a.docs-anchor')
		if (anchor) {
			e.preventDefault()
			const url = new URL(anchor.getAttribute('href') ?? '', location.href).href
			history.replaceState(history.state, '', url)
			if (await copyText(url)) (flash(anchor), confirmShellTip(anchor, 'Link copied'))
			return
		}
		const code = target.closest('code')
		if (code && !code.closest('pre, a, .parasol-code-block, .docs-code-path') && !getSelection()?.toString()) {
			if (await copyText(code.textContent ?? '')) (flash(code), confirmShellTip(code as HTMLElement, 'Copied'))
		}
	}

	// The command palette: ⌘K or / anywhere; the header's search field opens it on Search docs.
	let paletteOpen = $state(false)
	let paletteAt = $state<string | null>(null)
	let searchPages = $state<SearchPage[]>([])
	// link-ok: only the docs' own addresses (search.json, virtual:docs) come here
	const go = (href: string) => (location.href = href)
	const getIndex = () =>
		loadIndex(site.base).then(
			(pages) => (searchPages = pages),
			() => [] as SearchPage[],
		)
	const openSearch = () => {
		void getIndex()
		paletteAt = 'docs.search'
		paletteOpen = true
	}
	const actions = new ActionRegistry().register(
		{
			id: 'docs.search',
			label: 'Search docs',
			group: 'Docs',
			icon: 'lucide:search',
			keys: ['Mod+K', '/'],
			aliases: ['find', 'pages'],
			prepare: () => void getIndex(),
			page: async () => pageItems(await getIndex(), go),
			search: async (q) => searchDocs(await getIndex(), q, go),
			pageSearched: false,
			run: openSearch,
		},
		{ id: 'docs.copyPage', label: 'Copy page as Markdown', group: 'This page', icon: 'lucide:copy', run: () => void copyPage() },
		// link-ok: the page's own Markdown address, built from the docs' base
		{ id: 'docs.viewMarkdown', label: 'View page as Markdown', group: 'This page', icon: 'lucide:file-text', run: () => void window.open(markdownUrl(), '_blank', 'noopener') },
		...AI_APPS.map((app) => ({ id: `docs.ask.${app.id}`, label: `Open in ${app.name}`, group: 'This page', icon: app.icon, run: () => askIn(app, pagePrompt(page.meta.title, markdownUrl()), toaster) })),
		{ id: 'site.home', label: 'Go to home page', group: 'Go to', icon: 'lucide:house', run: () => go(site.homeUrl) },
		...(site.catalogUrl ? [{ id: 'site.catalog', label: 'Go to the catalog', group: 'Go to', icon: 'lucide:layout-grid', run: () => go(site.catalogUrl!) }] : []),
		{ id: 'site.github', label: 'Go to GitHub', group: 'Go to', icon: 'lucide:github', run: () => go(site.repoUrl) },
		themeAction(theme, () => {
			paletteAt = 'theme.set'
			paletteOpen = true
		}),
	)
	// While something is typed among the commands, the pages and their headings are found too.
	const finds = $derived<Item[]>(searchDocs(searchPages, '', go).concat(searchPages.flatMap((p) => p.headings.map((h) => ({ id: `doc:${p.id}#${h.id}`, label: h.text, group: p.title, icon: 'lucide:hash', run: () => go(`${p.href}#${h.id}`) })))))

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
			<NavTree items={s.items} current={page.id} onpick={after} />
		{/each}
	</nav>
{/snippet}

{#snippet brand()}
	<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 11.6A9.5 9.5 0 0 1 21.5 11.6A4.51 4.51 0 0 0 15.17 11.6A4.51 4.51 0 0 0 8.83 11.6A4.51 4.51 0 0 0 2.5 11.6Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /><path d="M12 10.3V18.4a2.5 2.5 0 0 1-5 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" /></svg>
	<span>Parasol UI</span>
{/snippet}

{#snippet siteLinks()}
	<!-- link-ok: site.* are the docs' own addresses, from the build's config (virtual:docs) -->
	<a class="docs-top-link" href={site.base} aria-current="true">Docs</a>
	{#if site.catalogUrl}<a class="docs-top-link" href={site.catalogUrl}>Catalog</a>{/if}
	<a class="docs-top-link" href={site.repoUrl}>GitHub</a>
{/snippet}

<svelte:window onkeydown={(e) => actions.handleKey(e)} />

<DesktopShell fill="window">
	{#snippet overlay()}
		<Toaster {toaster} />
		<CommandPalette bind:open={paletteOpen} bind:at={paletteAt} {actions} {finds} placeholder="Search docs and commands" remember="parasol-docs:palette-recent" />
	{/snippet}
	<div class="docs-scroll" bind:this={scroller}>
		<header class="docs-top">
			<!-- link-ok: the site's home, from the build's config (virtual:docs) -->
			<a class="docs-brand" href={site.homeUrl}>{@render brand()}</a>
			<!-- button-ok: a search field's look (Mintlify's, GitHub's), which opens the palette on Search docs -->
			<button type="button" class="docs-search" aria-label="Search docs" onclick={openSearch} onpointerenter={() => void getIndex()} data-testid="docs-search">
				<ParasolIcon name="lucide:search" />
				<span class="docs-search-text">Search docs</span>
				{#if mounted}<ShortcutKeys keys="Mod+K" />{/if}
			</button>
			<span class="docs-top-gap"></span>
			{#if !phone}{@render siteLinks()}{/if}
			<ThemeMenu {theme} bind:open={themeOpen} side="bottom" align="end">
				{#snippet trigger(props)}<BarButton {...props} icon="lucide:palette" label="Theme" labels="hide" />{/snippet}
			</ThemeMenu>
			{#if phone}<BarButton icon="lucide:menu" label="Menu" labels="hide" aria-haspopup="dialog" aria-controls="docs-menu" aria-expanded={drawerOpen} onclick={() => (drawerOpen = true)} data-testid="docs-menu-button" />{/if}
		</header>
		{#if phone}
			<SiteMenu bind:open={drawerOpen} homeUrl={site.homeUrl} {brand} links={menuLinks}>
				<div class="docs-menu-pages">{@render navList(() => (drawerOpen = false))}</div>
			</SiteMenu>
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
						<SplitButton variant="outline" size="sm" menuLabel="More ways to use this page" bind:open={copyMenu} align="end" onclick={copyPage} data-testid="docs-copy">
								<ParasolIcon name="lucide:copy" />{#if !phone}Copy page{/if}
								{#snippet menu()}
									<DropdownMenu.Item onSelect={copyPage}>
										<ParasolIcon name="lucide:copy" />
										<span class="docs-menu-row"><span>Copy page</span><small>Copy this page as Markdown for an AI app</small></span>
									</DropdownMenu.Item>
									<!-- link-ok: the page's own Markdown address, built from the docs' base -->
									<DropdownMenu.Item onSelect={() => window.open(markdownUrl(), '_blank', 'noopener')}>
										<ParasolIcon name="lucide:file-text" />
										<span class="docs-menu-row"><span>View as Markdown</span><small>Open this page as plain text</small></span>
									</DropdownMenu.Item>
									<DropdownMenu.Separator />
									{#each AI_APPS as app (app.id)}
										<DropdownMenu.Item onSelect={() => askIn(app, pagePrompt(page.meta.title, markdownUrl()), toaster)}>
											<ParasolIcon name={app.icon} />
											<span class="docs-menu-row"><span>Open in {app.name}</span><small>{app.prefill ? `Ask ${app.name} about this page` : `Copy a prompt and open ${app.name}`}</small></span>
										</DropdownMenu.Item>
									{/each}
								{/snippet}
							</SplitButton>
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
						<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the heading links are links; inline code's copy is a pointer shortcut, its text stays selectable) -->
							<div class="docs-body" onclick={pageClick}><Blocks blocks={rendered.blocks} /></div>
						{#if prev || next}
							<!-- link-ok: prev and next are pages from the docs' own nav (virtual:docs), not outside values -->
							<nav class="docs-pager" aria-label="Previous and next page">
								{#if prev}<a class="docs-pager-link" rel="prev" href={prev.href}><span class="docs-pager-label"><ParasolIcon name="lucide:arrow-left" />Previous</span><span class="docs-pager-title">{prev.title}</span></a>{:else}<span></span>{/if}
								{#if next}<a class="docs-pager-link docs-pager-next" rel="next" href={next.href}><span class="docs-pager-label">Next<ParasolIcon name="lucide:arrow-right" /></span><span class="docs-pager-title">{next.title}</span></a>{/if}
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
