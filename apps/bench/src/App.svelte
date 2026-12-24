<script lang="ts">
	import { DesktopShell, Sidebar, SidebarItem, SidebarSection, SidebarDrawer, EmptyState } from '@parasolui/ui/desktop'
	import { Notice } from '@parasolui/ui/notice'
	import { Button } from '@parasolui/ui/button'
	import { Toaster } from '@parasolui/ui/toast'
	import { ActionRegistry, bindingKeys, hostPlatform } from '@parasolui/ui/actions'
	import { createTheme, themeAction } from '@parasolui/ui/theme'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { viewport } from '@parasolui/ui/viewport'
	import { lazy, openLater, whenIdle } from '@parasolui/ui/lazy'
	import { layoutOf } from '@parasolui/views'
	import { tick } from 'svelte'
	import { toaster } from './toaster'
	import { PAGES, SECTIONS, bySlug, type Page } from './lib/schema'
	import { store, DATA } from './lib/data.svelte'
	import PageView from './PageView.svelte'
	import { settingsCode, shortcuts } from './prefs.svelte'
	import { THEME } from './theme-options'

	const theme = createTheme(THEME)

	let mode = $state<'open' | 'rail' | 'hidden'>('open')
	const phone = $derived(viewport.size === 'phone')
	let drawerOpen = $state(false)
	const openDrawer = () => (drawerOpen = true)

	let paletteOpen = $state(false)
	let paletteAt = $state<string | null>(null)
	// The palette's code comes once the first page's rows are in and the browser is idle: before that
	// the browser is idle too, waiting for the data, and the code would hold the data up.
	const palette = lazy(() => import('./command-palette'), 'The command bar', { pick: (m) => m.CommandPalette })
	const settled = $derived(store.loaded > 0 || !!store.failed)
	$effect(() => (settled ? whenIdle(palette) : undefined))
	const openPalette = (at: string | null) => {
		// Escape while its code is on its way: not wanted any more.
		let wanted = true
		const cancel = (e: KeyboardEvent) => {
			if (e.key === 'Escape') wanted = false
		}
		addEventListener('keydown', cancel, true)
		void openLater(
			palette,
			() => {
				if (!wanted) return
				paletteAt = at
				paletteOpen = true
			},
			{ toaster },
		).finally(() => removeEventListener('keydown', cancel, true))
	}

	// Settings: its code loads the first time it's opened, or as its row is pointed at.
	let settingsOpen = $state(false)
	let settingsPage = $state<string | null>(null)
	const openSettings = (after?: () => void) => {
		after?.()
		void openLater(settingsCode, () => (settingsOpen = true), { toaster })
	}
	let themeOpen = $state(false)

	const slugOf = () => location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]
	let slug = $state(slugOf())
	const page = $derived<Page>(bySlug.get(slug) ?? store.present[0] ?? PAGES[0])
	let view = $state<ReturnType<typeof PageView>>()
	void store.load(() => page)
	$effect(() => {
		store.section = page.section
		if (store.manifest) void store.need(page)
	})

	$effect(() => {
		const on = () => (slug = slugOf())
		addEventListener('hashchange', on)
		return () => removeEventListener('hashchange', on)
	})

	async function go(to: Page, after?: () => void) {
		after?.()
		if (to.slug === page.slug) return view?.focus()
		location.hash = store.addresses[to.slug].hrefOf(store.views[to.slug].current)
		slug = to.slug
		await tick()
		view?.focus()
	}

	const actions = new ActionRegistry().useOverrides(shortcuts).register(
		{
			id: 'palette.open',
			label: 'Command bar',
			group: 'View',
			icon: 'lucide:command',
			keys: ['Mod+K'],
			hidden: true,
			run: () => openPalette(null),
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
		{
			id: 'app.settings',
			label: 'Settings',
			group: 'View',
			icon: 'lucide:settings',
			keys: ['Mod+,'],
			run: () => openSettings(),
		},
		...PAGES.map((p) => ({ id: `go.${p.slug}`, label: `Go to ${p.section}: ${p.label}`, group: 'Go to', icon: p.icon, run: () => go(p) })),
		themeAction(theme, () => openPalette('theme.set')),
	)
	const finds = $derived(store.finds())
	/** Settings' shortcut (rebindable) as key caps, for its row's tooltip. */
	const settingsKeys = $derived.by(() => {
		const binding = actions.keysOf('app.settings')[0]
		return binding ? bindingKeys(binding, hostPlatform() === 'mac') : undefined
	})
</script>

<svelte:window onkeydown={(e) => actions.handleKey(e)} />

<!-- Settings, then Theme, at the sidebar's foot; Theme's picker opens beside it (above it in the phone's drawer). -->
{#snippet foot(after?: () => void)}
	<SidebarSection>
		<SidebarItem icon="lucide:settings" label="Settings" title={{ text: 'Settings', keys: settingsKeys }} prefetch={settingsCode.preload} onclick={() => openSettings(after)} data-testid="sidebar-settings" />
		<ThemeMenu {theme} bind:open={themeOpen} side={phone ? 'top' : 'right'} align={phone ? 'start' : 'end'}>
			{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" data-testid="sidebar-theme" />{/snippet}
		</ThemeMenu>
	</SidebarSection>
{/snippet}

{#snippet nav(after?: () => void)}
	{#each SECTIONS as section (section)}
		{@const list = store.present.filter((p) => p.section === section)}
		{#if list.length}
			<SidebarSection label={section}>
				{#each list as p (p.slug)}
					<SidebarItem icon={p.icon} label={p.label} count={store.count(p)?.toLocaleString()} active={p.slug === page.slug} prefetch={() => layoutOf(store.views[p.slug].view.kind).preload()} onclick={() => go(p, after)} />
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
					{@render foot(() => (drawerOpen = false))}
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
		{#if settingsCode.current}
			<settingsCode.current bind:open={settingsOpen} bind:page={settingsPage} {actions} />
		{/if}
		{#if palette.current}<palette.current {actions} {finds} bind:open={paletteOpen} at={paletteAt} placeholder="Search commands and rows" remember="parasol-bench:palette" />{/if}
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
			{#if Object.keys(store.unavailable).length}
				<Notice tone="warn" variant="bar" icon="lucide:triangle-alert">
					Couldn’t load {Object.entries(store.unavailable)
						.map(([key, why]) => `${key} (${why})`)
						.join('; ')}.
					{#snippet action()}<Button size="sm" variant="outline" onclick={() => store.retry()}>Try again</Button>{/snippet}
				</Notice>
			{/if}
			{#key page.slug}
				<PageView bind:this={view} {page} onmenu={phone ? openDrawer : undefined} />
			{/key}
		{/if}
	</main>
</DesktopShell>
