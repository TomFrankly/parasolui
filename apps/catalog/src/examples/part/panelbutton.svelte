<!-- PanelButton: a toolbar's tools, each opening a small panel. The count says what the panel holds. -->
<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { PanelButton } from '@parasolui/ui/panel-button'
	import { Switch } from '@parasolui/ui/switch'

	let open = $state<'filter' | 'sort' | null>(null)
	let unread = $state(true)
	let starred = $state(true)
	const filters = $derived(Number(unread) + Number(starred))
</script>

<div class="flex items-center gap-1">
	<PanelButton icon="lucide:list-filter" label="Filter" count={filters} class="w-64" bind:open={() => open === 'filter', (o) => (open = o ? 'filter' : null)}>
		<div class="flex flex-col p-2">
			<SettingRow label="Unread only"><Switch bind:checked={unread} aria-label="Unread only" /></SettingRow>
			<SettingRow label="Starred only"><Switch bind:checked={starred} aria-label="Starred only" /></SettingRow>
		</div>
	</PanelButton>
	<PanelButton icon="lucide:arrow-down-up" label="Sort" class="w-64" bind:open={() => open === 'sort', (o) => (open = o ? 'sort' : null)}>
		<p class="empty">Nothing is sorted yet.</p>
	</PanelButton>
</div>

<style>
	.empty {
		margin: 0;
		padding: var(--parasol-space-3);
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
</style>
