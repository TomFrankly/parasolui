<script lang="ts">
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Tabs, TabsContent, TabsList, TabsTrigger } from '@parasolui/ui/tabs'

	let tab = $state('overview')
	const PANELS = [
		{ value: 'overview', label: 'Overview', text: '12 notes, 3 of them pinned. Last edited today.' },
		{ value: 'activity', label: 'Activity', text: 'Ana renamed the notebook. Ben added two notes.' },
		{ value: 'members', label: 'Members', text: 'Ana Ruiz, Ben Okafor and Chloe Martin can edit.' },
	]
</script>

<div class="flex flex-col gap-4">
	<Tabs bind:value={tab}>
		<TabsList aria-label="Project">
			{#each PANELS as panel (panel.value)}<TabsTrigger value={panel.value}>{panel.label}</TabsTrigger>{/each}
			<TabsTrigger value="billing" disabled>Billing</TabsTrigger>
		</TabsList>
		{#each PANELS as panel (panel.value)}<TabsContent value={panel.value} class="min-h-10 py-1">{panel.text}</TabsContent>{/each}
	</Tabs>

	<Tabs bind:value={tab}>
		<TabsList variant="line" aria-label="Project, line" class="max-w-full overflow-x-auto">
			<TabsTrigger value="overview"><ParasolIcon name="lucide:list" />Overview</TabsTrigger>
			<TabsTrigger value="activity"><ParasolIcon name="lucide:calendar" />Activity</TabsTrigger>
			<TabsTrigger value="members"><ParasolIcon name="lucide:users" />Members</TabsTrigger>
		</TabsList>
		{#each PANELS as panel (panel.value)}<TabsContent value={panel.value} class="min-h-10 py-1">{panel.text}</TabsContent>{/each}
	</Tabs>

	<p class="text-label text-muted-foreground">
		Showing: {tab}. Click a tab, or focus one and use the arrow keys. Both sets share one value: the second is the line variant. Billing is disabled.
	</p>
</div>
