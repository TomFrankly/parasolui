<script lang="ts">
	import { ListHeader, Prose, SidebarDrawer, SidebarItem, SidebarSection } from '@parasolui/ui/desktop'
	import type { IconName } from '@parasolui/ui/icons'

	let open = $state(false)
	let view = $state('All mail')
	const rows: { label: string; icon: IconName; count?: number }[] = [
		{ label: 'All mail', icon: 'lucide:mail', count: 48 },
		{ label: 'Sent', icon: 'lucide:send' },
		{ label: 'Archive', icon: 'lucide:archive', count: 312 },
	]

	function go(label: string) {
		view = label
		open = false
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex h-40 max-w-xs flex-col overflow-hidden rounded-lg border border-border">
		<ListHeader title={view} onmenu={() => (open = true)} />
		<div class="p-4"><Prose tone="muted">A phone-sized page. Its sidebar is a drawer.</Prose></div>
	</div>
	<p class="text-label text-muted-foreground">Press the menu button. The drawer opens from the window’s start edge with the same rows a Sidebar takes. Pick a row, press Esc or click outside to close it.</p>
</div>

<SidebarDrawer bind:open title="Mail">
	<SidebarSection label="Library">
		{#each rows as row (row.label)}
			<SidebarItem icon={row.icon} label={row.label} count={row.count} active={view === row.label} onclick={() => go(row.label)} />
		{/each}
	</SidebarSection>
	<SidebarSection label="Labels">
		<SidebarItem hue="blue" label="Work" active={view === 'Work'} onclick={() => go('Work')} />
		<SidebarItem hue="green" label="Family" active={view === 'Family'} onclick={() => go('Family')} />
	</SidebarSection>
</SidebarDrawer>
