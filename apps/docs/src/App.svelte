<!--
  The docs' page, laid out as a website: the site's header (@parasolui/site's SiteHeader, the landing
  page's too, with its full-screen menu and Human / Agent switch), the nav down the left, the page, and "On this page" on the right. The kit's
  DesktopShell still holds it, for the skip link, tooltips and the popup layer. The prerender draws it with the page's HTML, and the browser
  hydrates it. On the dev server, Edit turns the page into the kit's PageEditor (edit/EditPage.svelte),
  which a build doesn't carry.
-->
<script lang="ts">
	import { onMount, tick, type Component, type Snippet } from 'svelte'
	import { DesktopShell, BarButton, CommandPalette, confirmShellTip } from '@parasolui/ui/desktop'
	import { setKitHost } from '@parasolui/ui/host'
	import { ActionRegistry, type Item } from '@parasolui/ui/actions'
	import { SplitButton } from '@parasolui/ui/split-button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { ShortcutKeys } from '@parasolui/ui/shortcut-keys'
	import { Textarea } from '@parasolui/ui/textarea'
	import { AudienceSwitch, SiteHeader, SiteHeaderButton, type Audience } from '@parasolui/site'
	import { Toaster } from '@parasolui/ui/toast'
	import { createTheme, themeAction } from '@parasolui/ui/theme'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import * as Popover from '@parasolui/ui/popover'
	import * as Drawer from '@parasolui/ui/drawer'
	import { isMacOs } from '@parasolui/ui/shortcut-keys'
	import { viewport } from '@parasolui/ui/viewport'
	import type { DocsPage } from 'virtual:docs'
	import { nav, pages, site } from 'virtual:docs'
	import { siteRouter } from './router'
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

	const siteTheme = createTheme(THEME)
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
	let menuOpen = $state(false)
	// The site's places, as the landing page's header lists them.
	const siteLinks = [
		{ label: 'Demo', href: site.demoUrl, newTab: true },
		{ label: 'Docs', href: site.base, current: true },
	]

	// Human / Agent, as on the landing page: Agent shows the page as the Markdown an agent reads
	// (`<page>.md`). `?for=agent` in the address keeps it, so it can be linked and survives a reload.
	let who = $state<Audience>('human')
	/** The address with the choice in it: the page's own (keepFor), and each link's the router follows. */
	function withFor(url: URL): URL {
		if (who === 'agent') url.searchParams.set('for', 'agent')
		else url.searchParams.delete('for')
		return url
	}
	/** Writes the choice into the address; again once the phone menu's history entry, where a pick there wrote it, is gone. */
	function keepFor() {
		const url = withFor(new URL(location.href))
		if (url.href !== location.href) history.replaceState(history.state, '', url)
	}
	function chooseFor(next: Audience) {
		if (next === 'agent') document.documentElement.dataset.for = 'agent'
		else delete document.documentElement.dataset.for
		keepFor()
	}
	onMount(() => {
		if (new URLSearchParams(location.search).get('for') !== 'agent') return
		who = 'agent'
		chooseFor('agent')
	})
	// Wide enough for the "On this page" column (app.css draws it from 72rem); narrower, the page
	// bar's On this page button opens the same list (a popover, or a drawer on a phone).
	let wide = $state(true)
	onMount(() => {
		const query = matchMedia('(width >= 72rem)')
		const read = () => (wide = query.matches)
		read()
		query.addEventListener('change', read)
		return () => query.removeEventListener('change', read)
	})
	let themeOpen = $state(false)
	let tocOpen = $state(false)
	let pagesOpen = $state(false)
	$effect(() => {
		if (wide) tocOpen = false
		if (!phone) pagesOpen = false
	})
	const showToc = $derived(who === 'human' && rendered.headings.filter((h) => h.level === 2 || h.level === 3).length > 1)
	// The phone's page bar names the section, and the page too once its title has scrolled away (TJF's).
	let titleGone = $state(false)
	$effect(() => {
		const title = article?.querySelector('.docs-title')
		if (!title || !scroller || !phone) {
			titleGone = false
			return
		}
		const seen = new IntersectionObserver(([e]) => (titleGone = !e.isIntersecting && e.boundingClientRect.top < (e.rootBounds?.top ?? 0) + 1), { root: scroller, rootMargin: '-96px 0px 0px 0px' })
		seen.observe(title)
		return () => seen.disconnect()
	})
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
	let searchPages = $state.raw<SearchPage[]>([])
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
		themeAction(siteTheme, () => {
			paletteAt = 'theme.set'
			paletteOpen = true
		}),
	)
	// While something is typed among the commands, the pages and their headings are found too.
	const finds = $derived<Item[]>(searchDocs(searchPages, '', go).concat(searchPages.flatMap((p) => p.headings.map((h) => ({ id: `doc:${p.id}#${h.id}`, label: h.text, group: p.title, icon: 'lucide:hash', run: () => go(`${p.href}#${h.id}`) })))))

	// The dev server's edit mode and live reload; `import.meta.env.DEV` is false in a build, so none of it is bundled.
	let EditPage = $state<Component<{ page: DocsPage; onclose: (page: DocsPage) => void; crumbs?: Snippet }> | null>(null)
	/** The site header's height (and the phone's page bar under it). */
	let topHeight = $state(0)
	/** The nav changed while a page was being edited: it's read again when editing ends. */
	let navStale = false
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
			else navStale = true
		})
	}
	// Another docs page is drawn in place (no reload, the nav keeps its scroll), at its own address.
	/** The page an address under the docs shows; the docs' root is the first page. */
	function pageAt(url: URL): string | null {
		const path = decodeURIComponent(url.pathname)
		if (editing || !path.startsWith(site.base)) return null
		const rest = path.slice(site.base.length).replace(/\/$/, '').replace(/\.html$/, '')
		if (!rest) return all[0].id
		return all.find((p) => p.id === rest)?.id ?? null
	}
	onMount(() =>
		siteRouter({
			resolve: pageAt,
			scroller: () => scroller,
			carry: withFor,
			// Not on the dev server, where a page's file can change between the fetch and the click.
			prefetch: import.meta.env.DEV ? undefined : (id) => void pages[id]?.().catch(() => {}),
			show: async (id) => {
				if (id === page.id) return true
				const load = pages[id]
				if (!load) return false
				page = (await load()).default
				tocOpen = pagesOpen = menuOpen = false
				await tick()
				// Focus goes to the new page's title, so a screen reader starts there.
				article?.querySelector<HTMLElement>('.docs-title')?.focus({ preventScroll: true })
				return true
			},
		}),
	)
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
	<!-- The page as Markdown, and the agents' index for the whole site (llmstxt.org's links). -->
	<link rel="alternate" type="text/markdown" href="{site.base}{page.id}.md" />
	<link rel="describedby" type="text/markdown" href="{site.base}index.md" />
</svelte:head>

{#snippet navList(after?: () => void)}
	<nav class="docs-nav-list" aria-label="Docs">
		{#each nav.sections as s (s.title)}
			<p class="docs-nav-head">{s.title}</p>
			<NavTree items={s.items} current={page.id} onpick={after} />
		{/each}
	</nav>
{/snippet}

{#snippet copyButton(iconOnly: boolean)}
	<SplitButton variant="outline" size="sm" menuLabel="More ways to use this page" bind:open={copyMenu} align="end" onclick={copyPage} aria-label={iconOnly ? 'Copy page' : undefined} data-testid="docs-copy">
		<ParasolIcon name="lucide:copy" />{#if !iconOnly}Copy page{/if}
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
{/snippet}

{#snippet searchField()}
	<!-- button-ok: a search field's look (Mintlify's, GitHub's), which opens the palette on Search docs -->
	<button type="button" class="docs-search" aria-label="Search docs" onclick={openSearch} onpointerenter={() => void getIndex()} data-testid="docs-search">
		<ParasolIcon name="lucide:search" />
		<span class="docs-search-text">Search docs</span>
		{#if mounted}<ShortcutKeys keys={isMacOs() ? '⌘K' : 'Ctrl+K'} />{/if}
	</button>
{/snippet}

<svelte:window onkeydown={(e) => actions.handleKey(e)} />

<DesktopShell fill="window">
	{#snippet overlay()}
		<Toaster {toaster} />
		<CommandPalette bind:open={paletteOpen} bind:at={paletteAt} {actions} {finds} placeholder="Search docs and commands" remember="parasol-docs:palette-recent" />
	{/snippet}
	<div class="docs-scroll" bind:this={scroller}>
		<div class="docs-top" bind:offsetHeight={topHeight}>
			<!-- link-ok: site.* are the docs' own addresses, from the build's config (virtual:docs) -->
			<SiteHeader home={site.homeUrl} logo="{import.meta.env.BASE_URL}favicon.svg" links={siteLinks} repo={site.repoUrl} bind:menuOpen menuId="docs-menu" onmenuleave={keepFor}>
				{#snippet extra(place)}<AudienceSwitch {place} bind:value={who} onchange={chooseFor} />{/snippet}
				{#snippet search()}
					<!-- On a phone the nav, and its search field, are in a drawer: Search docs is here instead. -->
					{#if phone}<SiteHeaderButton icon="search" label="Search docs" onclick={openSearch} onpointerenter={() => void getIndex()} data-testid="docs-search" />{/if}
				{/snippet}
				{#snippet theme()}
					<ThemeMenu theme={siteTheme} bind:open={themeOpen} side="bottom" align="end">
						{#snippet trigger(props)}<SiteHeaderButton {...props} icon="theme" label="Theme" />{/snippet}
					</ThemeMenu>
				{/snippet}
			</SiteHeader>
		</div>
		{#if phone}
			<!-- The page bar (TJF's): the docs' pages on the left, as the section and page you're on; On this page on the right. -->
			<div class="docs-bar">
				<!-- button-ok: the bar's own row, which opens the pages drawer, named by the section and page it shows (TJF's) -->
				<button type="button" class="docs-bar-pages" aria-haspopup="dialog" aria-expanded={pagesOpen} onclick={() => (pagesOpen = true)} data-testid="docs-pages-button">
					<ParasolIcon name="lucide:panel-left" />
					<span class="docs-bar-where" class:gone={titleGone}>
						<span>{section?.title ?? 'Docs'}</span>
						<span aria-hidden={!titleGone}>{page.meta.title}</span>
					</span>
					<span class="sr-only">, all pages</span>
				</button>
				{#if !editing}{@render copyButton(true)}{/if}
				{#if showToc && !editing}
					<BarButton icon="lucide:list" label="On this page" labels="hide" aria-haspopup="dialog" aria-expanded={tocOpen} onclick={() => (tocOpen = true)} data-testid="docs-toc-button" />
				{/if}
			</div>
			<Drawer.Root bind:open={pagesOpen}>
				<Drawer.Content>
					<Drawer.Header><Drawer.Title>Docs</Drawer.Title></Drawer.Header>
					<Drawer.Body><div class="docs-drawer-pages">{@render navList(() => (pagesOpen = false))}</div></Drawer.Body>
				</Drawer.Content>
			</Drawer.Root>
			<Drawer.Root bind:open={tocOpen}>
				<Drawer.Content>
					<Drawer.Header><Drawer.Title>On this page</Drawer.Title></Drawer.Header>
					<Drawer.Body><OnThisPage headings={rendered.headings} {scroller} head={false} onpick={() => (tocOpen = false)} /></Drawer.Body>
				</Drawer.Content>
			</Drawer.Root>
		{/if}
		<!-- --docs-top-h: the sticky header's height, so a bar that sticks under it (Edit's) stops there. -->
		<div class="docs-layout" data-phone={phone || undefined} style:--docs-top-h="{topHeight}px">
			{#if !phone}
				<aside class="docs-side">
					<!-- Search and the agents' index at the top of the nav (PostShiba's, Mintlify's). -->
					<div class="docs-side-top">
						{@render searchField()}
						<!-- link-ok: the docs' own index for agents, built beside the pages (docs-source.mjs) -->
						<a class="docs-agents" href="{site.base}index.md"><span>For agents</span><code>index.md</code></a>
					</div>
					{@render navList()}
				</aside>
			{/if}
			<main class="docs-main">
				{#snippet crumbs()}
					<!-- link-ok: the docs' own base, from the build's config -->
					<nav class="docs-crumbs" aria-label="Breadcrumb">
						<a href={site.base}>Docs</a>
						{#if section}<span aria-hidden="true">/</span><span>{section.title}</span>{/if}
					</nav>
				{/snippet}
				{#if !phone && !editing}
					<div class="docs-head">
						{@render crumbs()}
						{#if import.meta.env.DEV && page.file && !editing}
							<BarButton icon="lucide:pencil" label="Edit" onclick={startEditing} data-testid="docs-edit" />
						{/if}
						{#if !editing && !wide && showToc}
							<Popover.Root bind:open={tocOpen}>
								<Popover.Trigger>
									{#snippet child({ props })}<BarButton {...props} icon="lucide:list" label="On this page" labels="hide" data-testid="docs-toc-button" />{/snippet}
								</Popover.Trigger>
								<Popover.Content align="end" class="docs-toc-popover">
									<OnThisPage headings={rendered.headings} {scroller} onpick={() => (tocOpen = false)} />
								</Popover.Content>
							</Popover.Root>
						{/if}
						{#if !editing}{@render copyButton(false)}{/if}
					</div>
				{:else if import.meta.env.DEV && page.file && !editing}
					<div class="docs-head docs-head-edit"><BarButton icon="lucide:pencil" label="Edit" onclick={startEditing} data-testid="docs-edit" /></div>
				{/if}
				{#if import.meta.env.DEV && editing && EditPage}
					<EditPage
						{page}
						crumbs={phone ? undefined : crumbs}
						onclose={(saved) => {
							page = saved
							editing = false
							// A title or status saved while editing changes the nav: it's read again now.
							if (navStale) location.reload()
						}}
					/>
				{:else if who === 'agent'}
					<!-- Agent: the page as the Markdown a coding agent reads, the same text as <page>.md. -->
					<article class="docs-article docs-agent" bind:this={article} data-page={page.id}>
						<h1 class="docs-title" tabindex="-1" data-toc-skip>{page.meta.title}</h1>
						<!-- link-ok: the page's own Markdown address, built from the docs' base -->
						<p class="docs-lead">The page as Markdown, for a coding agent. It's also at <a href="{site.base}{page.id}.md">{page.id}.md</a>.</p>
						<Textarea class="docs-agent-md" readonly value={page.markdown} aria-label="{page.meta.title} as Markdown" spellcheck="false" />
					</article>
				{:else}
					<article class="docs-article" bind:this={article} data-page={page.id}>
						<h1 class="docs-title" tabindex="-1" data-toc-skip>{page.meta.title}</h1>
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
				{#if !editing && who === 'human'}<OnThisPage headings={rendered.headings} {scroller} />{/if}
			</aside>
		</div>
	</div>
</DesktopShell>
