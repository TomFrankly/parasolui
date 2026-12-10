<!--
  Help desk: a support inbox built on the kit. The sidebar lists the saved views with their counts;
  the view is ViewHost's List layout over the conversations, narrow beside the open conversation
  (its `page`: the thread, the reply box and the details pane). Deleting, undo, the triage keys,
  the phone's one pane at a time and the pane's width all come from ViewHost. Its commands
  (commands.svelte.ts) are in an action registry with the list's own, run from the command palette
  (⌘K, or Search in the sidebar) and by their keys while focus is in the demo.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { ViewHost, type SavedViews } from '@parasolui/views'
	import { CommandPalette, DesktopShell, MenuButton, Sidebar, SidebarDrawer, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { ActionRegistry, formatKey, hostPlatform } from '@parasolui/ui/actions'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import type { IconName } from '@parasolui/ui/icon'
	import Conversation from './Conversation.svelte'
	import { VIEWS, countOf, firstOf, source } from './desk.svelte'
	import { helpDeskCommands } from './commands.svelte'
	import { demoKeys } from '../shared/demo-keys'
	import { paletteHue } from '../shared/palette-hues'

	const toaster = createToaster()
	let host = $state<ReturnType<typeof ViewHost>>()
	let current = $state('inbox')
	const view = $derived(VIEWS.find((v) => v.id === current) ?? VIEWS[0])
	const views: SavedViews = { all: VIEWS, select: (id) => (current = id) }
	const counts = $derived(Object.fromEntries(VIEWS.map((v) => [v.id, countOf(v)])))

	// The demo's own width, not the window's: it sits in a small frame on a wide page.
	let width = $state(0)
	const phone = $derived(width > 0 && width < BREAKPOINTS.phone)
	let drawer = $state(false)
	/** The sidebar's width, and the list's beside an open conversation. */
	const SIDEBAR = 196
	const LIST = 320

	// Beside the list, a conversation is always open (design rule 48): the newest in the Inbox.
	// On a phone the list shows first.
	let opened = $state<string | null>(null)
	let started = false
	$effect(() => {
		if (started || width === 0) return
		started = true
		if (!phone) opened = firstOf(view) ?? null
	})

	async function pick(id: string) {
		current = id
		drawer = false
		await tick()
		host?.focus()
	}

	// ViewHost moves its list with ↑ ↓ Home End, and / and F, while focus is nowhere on the page.
	// On a landing page those keys belong to the page (they scroll it), so they stop at the body
	// unless focus is inside the demo; once it is, the view takes its keys as usual.
	const STRAY = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', '/', 'f', 'F'])
	$effect(() => {
		const body = document.body
		const guard = (e: KeyboardEvent) => {
			if (e.target === body && STRAY.has(e.key)) e.stopPropagation()
		}
		body.addEventListener('keydown', guard)
		return () => body.removeEventListener('keydown', guard)
	})

	let palette = $state(false)
	let paletteAt = $state<string | null>(null)
	const actions = new ActionRegistry()
	/** Opens a conversation: in the view on screen when it lists it, else in All conversations. */
	async function open(id: string) {
		if (host && host.model().position(id) < 0) {
			current = 'all'
			await tick()
		}
		host?.model().open(id)
	}
	let registered = false
	$effect(() => {
		if (!host || registered) return
		registered = true
		const h = host
		actions.register(
			{ id: 'app.palette', label: 'Search commands', group: 'App', keys: ['Mod+K'], inFields: true, hidden: true, run: () => (palette = true) },
			...helpDeskCommands({
				current: () => current,
				go: pick,
				open,
				canStep: (by) => h.canStep(by),
				step: (by) => h.step(by),
				openPalette: (at) => (paletteAt = at),
			}),
			...h.actions('view', 'List'),
		)
	})
	// Its keys only while focus is in the demo (or the last click was): it sits on a page.
	let root = $state<HTMLElement>()
	$effect(() => (root ? demoKeys(root, (e) => actions.handleKey(e)) : undefined))
	const paletteKeys = formatKey('Mod+K', hostPlatform() === 'mac')
	function search() {
		drawer = false
		palette = true
	}
</script>

{#snippet nav()}
	<SidebarSection>
		<SidebarItem icon="lucide:search" label="Search" title={{ text: 'Search commands', keys: paletteKeys }} onclick={search} />
	</SidebarSection>
	<SidebarSection>
		{#each VIEWS as v (v.id)}
			<SidebarItem icon={v.icon as IconName} label={v.name} count={counts[v.id] || undefined} active={current === v.id} onclick={() => pick(v.id)} />
		{/each}
	</SidebarSection>
{/snippet}

<div class="hd flex min-h-0 min-w-0 flex-1" bind:clientWidth={width} bind:this={root} data-testid="helpdesk">
	<DesktopShell fill="parent">
		{#snippet sidebar()}
			{#if !phone}
				<Sidebar title="Bramblewood" label="Views" width={SIDEBAR}>{@render nav()}</Sidebar>
			{/if}
		{/snippet}
		{#snippet overlay()}
			<Toaster {toaster} undoKey />
		{/snippet}
		{#if width}
		<ViewHost
			bind:this={host}
			{source}
			{view}
			{views}
			bind:opened
			tabs={false}
			toolbar="compact"
			history="none"
			paneId=""
			triage
			viewMin={280}
			pageWidth={{ default: Math.max(360, width - SIDEBAR - LIST), min: 360, max: 4000 }}
			{toaster}>
			{#snippet lead()}
				{#if phone}<MenuButton onclick={() => (drawer = true)} />{/if}
				<h2 class="hd-title text-foreground-strong truncate font-semibold">{view.name}</h2>
			{/snippet}
			{#snippet page(p)}
				<Conversation {p} model={() => host?.model()} {toaster} {actions} />
			{/snippet}
		</ViewHost>
		{/if}
	</DesktopShell>
	{#if phone}
		<SidebarDrawer bind:open={drawer} title="Bramblewood">{@render nav()}</SidebarDrawer>
	{/if}
	<CommandPalette bind:open={palette} bind:at={paletteAt} {actions} hues={paletteHue} placeholder="Search commands and conversations" />
</div>

<style>
	.hd-title {
		min-width: 0;
		margin: 0;
		font-size: var(--parasol-type-body);
	}
</style>
