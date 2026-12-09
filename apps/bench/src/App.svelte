<!--
  Parasol Bench: public-domain collections (artworks, books, YouTube videos, films, earthquakes and
  the people, places and subjects they share) on Parasol UI's data views. A reference app and a test
  bench for speed at size. The sidebar lists pages in sections by the kind of thing they show, with
  their counts; the address says which page, its view and the open row (`#/artworks/gallery/123`);
  ⌘K searches every named row.
-->
<script lang="ts">
	import { DesktopShell, Sidebar, SidebarItem, SidebarSection, SidebarDrawer, CommandPalette, EmptyState } from '@parasolui/ui/desktop'
	import { Notice } from '@parasolui/ui/notice'
	import { Toaster } from '@parasolui/ui/toast'
	import { ActionRegistry } from '@parasolui/ui/actions'
	import { createTheme, themeAction } from '@parasolui/ui/theme.svelte'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { viewport } from '@parasolui/ui/viewport.svelte'
	import { tick } from 'svelte'
	import { toaster } from './toaster'
	import { PAGES, SECTIONS, bySlug, type Page } from './lib/schema'
	import { store, DATA } from './lib/data.svelte'
	import PageView from './PageView.svelte'

	const theme = createTheme({ key: 'parasol-bench:theme', darkClass: true })

	let mode = $state<'open' | 'rail' | 'hidden'>('open')
	const phone = $derived(viewport.size === 'phone')
	let drawerOpen = $state(false)
	const openDrawer = () => (drawerOpen = true)

	let paletteOpen = $state(false)
	let paletteAt = $state<string | null>(null)

	/** The page the address names (`#/<slug>/…`), the first the data has when it names none. */
	const slugOf = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]
	let slug = $state(slugOf())
	const page = $derived<Page>(bySlug.get(slug) ?? store.present[0] ?? PAGES[0])
	let view = $state<ReturnType<typeof PageView>>()
	void store.load()
	$effect(() => {
		store.section = page.section
		if (store.manifest) void store.need(page)
	})

	$effect(() => {
		const on = () => (slug = slugOf())
		addEventListener('hashchange', on)
		return () => removeEventListener('hashchange', on)
	})

	/** Goes to a page (its current view), and puts the keys in it. */
	async function go(to: Page, after?: () => void) {
		after?.()
		if (to.slug === page.slug) return view?.focus()
		location.hash = store.addresses[to.slug].hrefOf(store.views[to.slug].current)
		slug = to.slug
		await tick()
		view?.focus()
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
		{
			id: 'view.toggleSidebar',
			label: 'Show or hide sidebar',
			labelNow: () => (mode === 'open' ? 'Collapse sidebar' : 'Expand sidebar'),
			group: 'View',
			icon: 'lucide:panel-left',
			keys: ['Mod+.'],
			run: () => {
				if (phone) drawerOpen = !drawerOpen
				else mode = mode === 'open' ? 'rail' : 'open'
			},
		},
		...PAGES.map((p) => ({ id: `go.${p.slug}`, label: `Go to ${p.section}: ${p.label}`, group: 'Go to', icon: p.icon, run: () => go(p) })),
		themeAction(theme, () => {
			paletteAt = 'theme.set'
			paletteOpen = true
		}),
	)
	const finds = $derived(store.finds())
</script>

<svelte:window onkeydown={(e) => actions.handleKey(e)} />

{#snippet foot()}
	<div class="flex min-w-0 flex-col items-start gap-1">
		<ThemeMenu {theme} />
	</div>
{/snippet}

{#snippet nav(after?: () => void)}
	{#each SECTIONS as section (section)}
		{@const list = store.present.filter((p) => p.section === section)}
		{#if list.length}
			<SidebarSection label={section}>
				{#each list as p (p.slug)}
					<SidebarItem icon={p.icon} label={p.label} count={store.count(p)?.toLocaleString()} active={p.slug === page.slug} onclick={() => go(p, after)} />
				{/each}
			</SidebarSection>
		{/if}
	{/each}
{/snippet}

<DesktopShell fill="window">
	{#snippet sidebar()}
		{#if phone}
			<SidebarDrawer bind:open={drawerOpen} title="Parasol Bench">
				{@render nav(() => (drawerOpen = false))}
				{#snippet footer()}
					{@render foot()}
				{/snippet}
			</SidebarDrawer>
		{:else}
			<Sidebar title="Parasol Bench" bind:mode>
				{@render nav()}
				{#snippet footer()}
					{@render foot()}
				{/snippet}
			</Sidebar>
		{/if}
	{/snippet}
	{#snippet overlay()}
		<Toaster {toaster} undoKey />
		<CommandPalette {actions} {finds} bind:open={paletteOpen} at={paletteAt} placeholder="Search commands and rows" remember="parasol-bench:palette" />
	{/snippet}
	<main class="flex min-h-0 min-w-0 flex-1 flex-col">
		{#if store.failed}
			<EmptyState icon="lucide:database" title="No bench data" description={`${store.failed}. Set BENCH_DATA_URL to the bench data's folder or address (see apps/bench/README.md).`} />
		{:else}
			{#if store.problems.length}
				<Notice tone="warn" variant="bar" icon="lucide:triangle-alert">
					The data doesn’t match its manifest ({DATA}/manifest.json): {store.problems.join('; ')}
				</Notice>
			{/if}
			{#key page.slug}
				<PageView bind:this={view} {page} onmenu={phone ? openDrawer : undefined} />
			{/key}
		{/if}
	</main>
</DesktopShell>
