<!--
  Help desk: a support inbox built on the kit. The sidebar lists the saved views with their counts;
  the view is ViewHost's List layout over the conversations, narrow beside the open conversation
  (its `page`: the thread, the reply box and the details pane). Deleting, undo, the triage keys,
  the phone's one pane at a time and the pane's width all come from ViewHost. Its commands
  (commands.svelte.ts) are in an action registry with the list's own, run from the command palette
  (⌘K, or Search at the top of the sidebar, as every demo's) and by their
  keys while focus is in the demo. On a phone the shell
  is a stack: home is the list of views with a search field on top, and a view is pushed over it.
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { ViewHost, type SavedViews } from '@parasolui/views'
	import { orderAt } from '@parasolui/views/core'
	import { BarButton, CommandPalette, DesktopShell, Sidebar, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import { ActionRegistry, formatKey, hostPlatform } from '@parasolui/ui/actions'
	import { Toaster, createToaster } from '@parasolui/ui/toast'
	import { BREAKPOINTS } from '@parasolui/ui/viewport'
	import type { IconName } from '@parasolui/ui/icon'
	import Conversation from './Conversation.svelte'
	import { ME, VIEWS, countOf, firstOf, source } from './desk.svelte'
	import { helpDeskCommands } from './commands.svelte'
	import { demoKeys } from '../shared/demo-keys'
	import { paletteHue } from '../shared/palette-hues'
	import { lookRoot } from '../shared/appearance.svelte'
	import { DemoChrome, SIDEBAR } from '../shared/chrome.svelte'
	import DemoSettings from '../shared/DemoSettings.svelte'
	import { FoldedSections } from '../shared/folded.svelte'
	import SidebarFoot from '../shared/SidebarFoot.svelte'
	import SidebarSearch from '../shared/SidebarSearch.svelte'
	import { BRAMBLEWOOD } from '../shared/workspace'

	const toaster = createToaster()
	let host = $state<ReturnType<typeof ViewHost>>()
	let current = $state('inbox')
	const view = $derived(VIEWS.find((v) => v.id === current) ?? VIEWS[0])
	const views: SavedViews = { all: VIEWS, select: (id) => (current = id) }
	const counts = $derived(Object.fromEntries(VIEWS.map((v) => [v.id, countOf(v)])))

	// The demo's own width, not the window's: it sits in a small frame on a wide page.
	let width = $state(0)
	const phone = $derived(width > 0 && width < BREAKPOINTS.phone)
	/** On a phone: a view is pushed over home (the views). */
	let pushed = $state(false)
	let narrow = $state(false)
	/** The list's width beside an open conversation. */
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
		if (narrow) pushed = true
		await tick()
		host?.focus()
	}

	/** Sets one property of every selected conversation, as one step to undo. When that takes the open one out of the view, the next still in it opens. */
	async function setAll(rows: string[], field: string, value: string, label: string, done: string, after = '') {
		const vm = host?.model()
		const before = rows.map((row) => ({ row, field, value: source.cell(row, field).value }))
		const at = vm && opened ? vm.position(opened) : -1
		const was = opened
		source.write(rows.map((row) => ({ row, field, value })), label)
		vm?.sel.clear()
		await tick()
		if (vm && was && at >= 0 && vm.position(was) < 0) {
			const next = orderAt(vm.order, Math.min(at, vm.order.length - 1))
			if (next && !narrow) vm.open(next, 'side')
			else vm.close()
		}
		host?.focus()
		toaster.show({
			status: 'success',
			title: `${done} ${rows.length} conversations${after}`,
			action: { label: 'Undo', undo: true, onClick: () => source.write(before, `Undo ${label}`) },
		})
	}

	let palette = $state(false)
	let paletteAt = $state<string | null>(null)
	const actions = new ActionRegistry()
	/** Settings and the Theme menu, as every demo's sidebar foot opens them. Settings has Appearance only: the desk keeps nothing else. */
	const chrome = new DemoChrome()
	/** Opens a conversation: in the view on screen when it lists it, else in All conversations. */
	async function open(id: string) {
		if (host && host.model().position(id) < 0) {
			current = 'all'
			await tick()
		}
		if (narrow) pushed = true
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
			...chrome.actions(() => (paletteAt = 'theme.set')),
			...h.actions('view', 'List'),
		)
	})
	// Its keys only while focus is in the demo (or the last click was): it sits on a page.
	let root = $state<HTMLElement>()
	$effect(() => (root ? demoKeys(root, (e) => actions.handleKey(e)) : undefined))
	const paletteKeys = formatKey('Mod+K', hostPlatform() === 'mac')
	const search = () => (palette = true)
	const sections = new FoldedSections('helpdesk')
	/** The agent's own queues, which stay at the top; the rest are under Views. */
	const MINE = ['inbox', 'mine']
</script>

{#snippet viewRow(v: (typeof VIEWS)[number])}
	<SidebarItem icon={v.icon as IconName} label={v.name} count={counts[v.id] || undefined} active={current === v.id} onclick={() => pick(v.id)} />
{/snippet}

{#snippet nav()}
	<SidebarSection>
		{#if !narrow}<SidebarSearch onsearch={search} text="Search commands and conversations" testid="helpdesk" />{/if}
		{#each VIEWS.filter((v) => MINE.includes(v.id)) as v (v.id)}{@render viewRow(v)}{/each}
	</SidebarSection>
	<SidebarSection label="Views" bind:open={() => sections.open('views'), (v) => sections.set('views', v)}>
		{#each VIEWS.filter((v) => !MINE.includes(v.id)) as v (v.id)}{@render viewRow(v)}{/each}
	</SidebarSection>
{/snippet}

<!-- The sidebar's foot: Settings and Theme, as every demo's. -->
{#snippet foot()}
	<SidebarFoot {chrome} phone={narrow} testid="helpdesk" workspace={BRAMBLEWOOD} />
{/snippet}

<div class="hd relative flex min-h-0 min-w-0 flex-1 overflow-hidden" bind:clientWidth={width} bind:this={root} {@attach lookRoot} data-testid="helpdesk">
	<DesktopShell fill="parent" embedded stack={BREAKPOINTS.phone} bind:pushed bind:narrow onsearch={search} searchLabel="Search conversations" searchKeys={paletteKeys}>
		{#snippet sidebar()}
			<Sidebar title={narrow ? 'Help desk' : undefined} toggleAt="start" label="Views" width={SIDEBAR} footer={foot}>{@render nav()}</Sidebar>
		{/snippet}
		{#snippet overlay()}
			<Toaster {toaster} undoKey hotkeysWithin={root} />
			<DemoSettings {chrome} phone={narrow} />
		{/snippet}
		{#if width}
		<ViewHost
			bind:this={host}
			{source}
			{view}
			{views}
			bind:opened
			tabs={false}
			searchPlaceholder="Find tickets"
			toolbar="compact"
			selectionBar="foot"
			nouns={{ row: ['conversation', 'conversations'], property: ['property', 'properties'] }}
			history="none"
			paneId=""
			strayKeys={false}
			triage
			viewMin={280}
			pageWidth={{ default: Math.max(360, width - SIDEBAR - LIST), min: 360, max: 4000 }}
			{toaster}>
			{#snippet selectionActions(rows)}
				{#if rows.some((id) => source.cell(id, 'status').value !== 'closed')}
					<BarButton icon="lucide:circle-check" label="Close conversations" short="Close" onclick={() => setAll(rows, 'status', 'closed', 'Close conversations', 'Closed')} data-testid="hd-close-many" />
				{:else}
					<BarButton icon="lucide:rotate-ccw" label="Reopen conversations" short="Reopen" onclick={() => setAll(rows, 'status', 'open', 'Reopen conversations', 'Reopened')} data-testid="hd-reopen-many" />
				{/if}
				<BarButton icon="lucide:circle-user" label="Assign to me" short="Assign" onclick={() => setAll(rows, 'assignee', ME, 'Assign to me', 'Assigned', ' to you')} data-testid="hd-assign-many" />
			{/snippet}
			{#snippet lead()}
				<h2 class="hd-title text-foreground-strong truncate font-semibold">{view.name}</h2>
			{/snippet}
			{#snippet page(p)}
				<Conversation {p} model={() => host?.model()} {toaster} {actions} />
			{/snippet}
		</ViewHost>
		{/if}
	</DesktopShell>
	<CommandPalette bind:open={palette} bind:at={paletteAt} {actions} hues={paletteHue} placeholder="Search commands and conversations" container="parent" screen={narrow || undefined} />
</div>

<style>
	.hd-title {
		min-width: 0;
		margin: 0;
		font-size: var(--parasol-type-body);
	}
</style>
