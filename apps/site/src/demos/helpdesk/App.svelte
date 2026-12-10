<!--
  Help desk: a support inbox built on the kit. The sidebar lists the saved views with their counts;
  the view is ViewHost's List layout over the conversations, narrow beside the open conversation
  (its `page`: the thread, the reply box and the details pane). Deleting, undo, the triage keys,
  the phone's one pane at a time and the pane's width all come from ViewHost.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { ViewHost, type SavedViews } from '@parasolui/views'
	import { DesktopShell, MenuButton, Sidebar, SidebarDrawer, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import type { IconName } from '@parasolui/ui/icon'
	import Conversation from './Conversation.svelte'
	import { VIEWS, countOf, firstOf, source } from './desk.svelte'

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
</script>

{#snippet nav()}
	<SidebarSection>
		{#each VIEWS as v (v.id)}
			<SidebarItem icon={v.icon as IconName} label={v.name} count={counts[v.id] || undefined} active={current === v.id} onclick={() => pick(v.id)} />
		{/each}
	</SidebarSection>
{/snippet}

<div class="hd flex min-h-0 min-w-0 flex-1" bind:clientWidth={width} data-testid="helpdesk">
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
				<Conversation {p} model={() => host?.model()} {toaster} />
			{/snippet}
		</ViewHost>
		{/if}
	</DesktopShell>
	{#if phone}
		<SidebarDrawer bind:open={drawer} title="Bramblewood">{@render nav()}</SidebarDrawer>
	{/if}
</div>

<style>
	.hd-title {
		min-width: 0;
		margin: 0;
		font-size: var(--parasol-type-body);
	}
</style>
