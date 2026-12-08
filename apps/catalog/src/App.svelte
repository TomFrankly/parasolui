<!--
  The Parasol UI catalog: a Notion-style database of every piece in the repo (parts, rules, themes,
  flourishes), built only from the kit. It's the kit's documentation and its testbed at once: each
  entry opens in a pane beside the list, parts show a live demo, and every theme can be tried on
  the whole window.
-->
<script lang="ts">
	import { CommandPalette, DesktopShell, ShortcutSheet, Sidebar, SidebarDrawer, SidebarItem, SidebarSection, type SidebarMode } from '@parasolui/ui/desktop'
	import { MarkupMode } from '@parasolui/markup'
	import { Toaster } from '@parasolui/ui/toast'
	import { ThemeMenu } from '@parasolui/ui/theme-picker'
	import { viewport } from '@parasolui/ui/viewport.svelte'
	import { FAMILIES, KINDS, index, kindOf } from './catalog-index'
	import { draftCount } from './draft-saved'
	import { extras } from './extras.svelte'
	import PageTree from './wiki/PageTree.svelte'
	import { afterRows, lazy, whenIdle } from './lazy.svelte'
	import { pageEditor } from '@parasolui/views/page/page-editor'
	import type { Component } from 'svelte'
	import ViewsNav from './ViewsNav.svelte'
	import Settings from './Settings.svelte'
	import { theme } from './theme.svelte'
	import { look } from './look.svelte'
	import { toaster } from './toaster'
	import { actions, tips, ui } from './ui.svelte'
	import { installUndoRouter } from '@parasolui/ui/undo-router'

	// Pages a copy of the catalog adds from src/private/, a folder the kit doesn't ship
	// (extras.svelte.ts); without the folder this matches nothing.
	import.meta.glob('./private/index.ts', { eager: true })

	// Each page loads when it's first shown (its own chunk), the open one at once; pointing at or
	// focusing a sidebar row loads its page ahead, so the switch draws it straight away.
	// A data view's page loads the page editor too, as soon as its first rows are drawn: a row opened
	// soon after then has its page to type in at once (it would load on the first open otherwise),
	// and the editor's modules don't hold up the rows.
	const withEditor = <T,>(load: Promise<T>) =>
		load.then((m) => {
			afterRows(() => pageEditor.preload())
			return m
		})
	const page = {
		entries: lazy(() => import('./pages/Entries.svelte')),
		views: lazy(() => withEditor(import('./pages/Views.svelte'))),
		pages: lazy(() => import('./pages/Pages.svelte')),
		collection: lazy(() => withEditor(import('./pages/Collection.svelte'))),
		// It takes no onmenu (a phone draws the list instead).
		rule: lazy(() => withEditor(import('./pages/RulesView.svelte') as Promise<{ default: Component<{ onmenu?: () => void }> }>)),
	}
	/**
	 * Added pages (extras.svelte.ts), made lazy as they're added. Not while drawing: a page's state
	 * made inside the template's own reading of it wouldn't redraw it once loaded.
	 */
	const extraPages = new Map<string, ReturnType<typeof lazy<Component<{ onmenu?: () => void }>>>>()
	const addExtraPages = () => {
		for (const p of extras.current?.pages ?? []) if (!extraPages.has(p.id)) extraPages.set(p.id, lazy(() => withEditor(p.load())))
	}
	addExtraPages()
	extras.onAdd('pages', addExtraPages)
	/** The page a view is drawn by. */
	function pageOf(view: typeof ui.view) {
		const extra = extraPages.get(view)
		if (extra) return extra
		return view === 'rule' && viewport.phone ? page.entries : view in page ? page[view as keyof typeof page] : page.entries
	}
	/** Loads a view's page ahead: spread on its sidebar row. */
	const ahead = (view: typeof ui.view) => ({ onpointerenter: () => pageOf(view).load(), onfocus: () => pageOf(view).load() })

	const count = (kind: string) => index.filter((e) => e.kind === kind).length
	/** Checks that fail right now (with the draft): worked out once the window is idle, as it runs every check. */
	const failing = lazy(() => import('./failing.svelte'))
	whenIdle(() => failing.load())
	const failed = $derived(failing.peek?.() ?? 0)
	let drawer = $state(false)

	// A compact window starts on the rail.
	let mode = $state<SidebarMode>(viewport.compact ? ui.sidebarCollapse : ui.sidebar)
	$effect(() => {
		mode = ui.sidebar
	})
	$effect(() => {
		ui.sidebar = mode
	})

	function go(view: typeof ui.view) {
		ui.view = view
		drawer = false
	}
	/** ⌘K finds every entry by name once something is typed: parts, rules, tokens and the rest; ↵ opens it. */
	const entryFinds = index.map((e) => ({ id: `entry:${e.id}`, label: e.name, group: kindOf(e.kind).label, icon: kindOf(e.kind).icon, run: () => ui.show(e.id) }))

	// ⌘Z with focus outside any field (the sidebar, the theme menu) undoes the last thing changed:
	// the page being edited, a toast's Undo.
	$effect(() => installUndoRouter())
</script>

<svelte:window onkeydown={(e) => actions.handleKey(e)} />
<MarkupMode app="Parasol UI catalog" storageKey="parasol-catalog:markup" />

{#snippet nav()}
	<SidebarSection label="Foundations">
		{#each FAMILIES as f (f.id)}
			<SidebarItem icon={f.icon} label={f.label} count={index.filter((t) => t.kind === 'token' && t.family === f.id).length} active={ui.view === f.id} onclick={() => go(f.id)} {...ahead(f.id)} />
		{/each}
	</SidebarSection>
	<SidebarSection label="Catalog">
		<SidebarItem icon="lucide:library" label="Everything" count={index.length} active={ui.view === 'all'} onclick={() => go('all')} {...ahead('all')} />
		{#each KINDS as k (k.id)}
			<SidebarItem icon={k.icon} label={k.label} count={k.id === 'check' && failed ? `${failed} failing` : count(k.id)} active={ui.view === k.id} onclick={() => go(k.id)} {...ahead(k.id)} />
		{/each}
		<SidebarItem icon="lucide:pencil-line" label="Draft" count={draftCount()} active={ui.view === 'draft'} onclick={() => go('draft')} {...ahead('draft')} />
	</SidebarSection>
	<ViewsNav ongo={(page = 'views') => go(page)} rail={!viewport.phone && mode === 'rail'} />
	<PageTree ongo={() => go('pages')} rail={!viewport.phone && mode === 'rail'} />
	{#if extras.current}
		<SidebarSection label={extras.current.section}>
			{#each extras.current.pages as p (p.id)}
				<SidebarItem icon={p.icon} label={p.label} count={p.count?.()} active={ui.view === p.id} onclick={() => go(p.id)} {...ahead(p.id)} />
			{/each}
		</SidebarSection>
	{/if}
{/snippet}

<DesktopShell fill="window">
	{#snippet sidebar()}
		{#if viewport.phone}
			<SidebarDrawer bind:open={drawer} title="Parasol UI">{@render nav()}</SidebarDrawer>
		{:else}
			<Sidebar title="Parasol UI" collapse={ui.sidebarCollapse} bind:mode>
				{@render nav()}
				{#snippet footer()}
					<SidebarSection>
						<SidebarItem icon="lucide:search" label="Search commands" title={{ text: 'Search commands', keys: '⌘K' }} onclick={() => (ui.palette = true)} />
						<SidebarItem icon="lucide:settings" label="Settings" title={{ text: 'Settings', keys: '⌘,' }} onclick={() => (ui.settings = true)} />
						<ThemeMenu {theme} {look} bind:open={ui.themeMenu} bind:page={ui.themePage} side="right" align="end">
							{#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
						</ThemeMenu>
					</SidebarSection>
				{/snippet}
			</Sidebar>
		{/if}
	{/snippet}

	<!-- RulesView is the trial of one catalog list drawn by the data views (the others keep their own list); a phone keeps the list. -->
	{@const Page = pageOf(ui.view).current}
	{#if Page}<Page onmenu={viewport.phone ? () => (drawer = true) : undefined} />{/if}

	{#snippet overlay()}
		<CommandPalette bind:open={ui.palette} bind:at={ui.paletteAt} {actions} finds={entryFinds} placeholder="Search commands, parts, rules and tokens" remember="parasol-catalog:palette-recent" {tips} />
		<ShortcutSheet bind:open={ui.shortcuts} {actions} remember="parasol-catalog:shortcut-platform" />
		{#if extras.current?.overlay}
			{@const Overlay = extras.current.overlay}
			<Overlay />
		{/if}
		<Settings />
		<Toaster {toaster} undoKey />
	{/snippet}
</DesktopShell>
