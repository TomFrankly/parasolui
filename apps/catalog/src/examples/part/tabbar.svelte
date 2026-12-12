<!--
  TabBar in a phone-sized DesktopShell with `stack` (the narrow-shell gallery's E3): home is the
  sidebar's rows with the tab bar under them, a row pushes its page with Back, Search opens the
  command bar as a search screen and New makes a page.
-->
<script lang="ts" module>
	export const also = ['part:shellstack']
</script>

<script lang="ts">
	import { ActionRegistry } from '@parasolui/ui/actions'
	import { CommandPalette, DesktopShell, PageHeader, Prose, Sidebar, SidebarItem, SidebarSection, TabBar, type TabBarItem } from '@parasolui/ui/desktop'
	import type { IconName } from '@parasolui/ui/icon'

	type Page = { id: string; label: string; icon: IconName; text: string }
	const pages = $state<Page[]>([
		{ id: 'mail', label: 'Mail', icon: 'lucide:mail', text: 'A row on home pushes its page over it, with Back in its header.' },
		{ id: 'files', label: 'Files', icon: 'lucide:folder', text: 'Back goes home again; in a full-window app so does the browser’s Back.' },
		{ id: 'settings', label: 'Settings', icon: 'lucide:settings', text: 'The tab bar stays on home; a page has the whole screen.' },
	])
	let page = $state('mail')
	let pushed = $state(false)
	let tab = $state('home')
	let searching = $state(false)
	const current = $derived(pages.find((p) => p.id === page) ?? pages[0])

	function newPage() {
		const id = `page-${pages.length + 1}`
		pages.push({ id, label: `Untitled ${pages.length - 2}`, icon: 'lucide:file', text: 'New pages open at once, pushed over home.' })
		page = id
		pushed = true
	}
	const tabs: TabBarItem[] = [
		{ id: 'home', label: 'Home', icon: 'lucide:house' },
		{ id: 'search', label: 'Search', icon: 'lucide:search' },
		{ id: 'inbox', label: 'Inbox', icon: 'lucide:inbox', count: 3 },
		{ id: 'new', label: 'New', icon: 'lucide:file-plus', onclick: newPage },
	]

	const actions = new ActionRegistry()
	actions.register(
		...pages.map((p) => ({ id: `go.${p.id}`, label: p.label, group: 'Pages', run: () => ((page = p.id), (pushed = true)) })),
		{ id: 'page.new', label: 'New page', group: 'Pages', run: newPage },
	)
	$effect(() => {
		if (!searching && tab === 'search') tab = 'home'
	})
</script>

<div class="flex flex-col gap-2">
	<div class="relative h-[34rem] w-[22.5rem] max-w-full overflow-hidden rounded-xl border border-border">
		<DesktopShell fill="parent" embedded stack bind:pushed>
			{#snippet sidebar()}
				<Sidebar title="Acme" collapsible={false}>
					<SidebarSection label="Workspace">
						{#each pages as p (p.id)}
							<SidebarItem icon={p.icon} label={p.label} active={page === p.id} onclick={() => (page = p.id)} />
						{/each}
					</SidebarSection>
				</Sidebar>
			{/snippet}
			{#snippet tabBar()}
				<TabBar label="Acme" items={tabs} bind:value={tab} onselect={(id) => (searching = id === 'search')} />
			{/snippet}

			<PageHeader title={current.label} level={2} sidebarToggle />
			<div class="p-4"><Prose>{current.text}</Prose></div>
		</DesktopShell>
		<CommandPalette bind:open={searching} {actions} placeholder="Search pages" container="parent" screen />
	</div>
	<p class="text-label text-muted-foreground">A phone's tab bar, here at the bottom of a DesktopShell's narrow stack. Pick a row to push its page, then Back. Search opens the command bar as a search screen, and New makes a page and shows it. Each tab is a Tab stop; ← → move between them.</p>
</div>
