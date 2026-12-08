<!-- TabPanel: the panel a tab row shows, labelled by its tab. -->
<script lang="ts">
	import { PaneTabs, TabPanel } from '@parasolui/ui/tab-strip'
	let value = $state('one')
</script>

<div class="flex flex-col gap-2">
	<div>
		<PaneTabs
			id="ex-panel"
			items={[
				{ id: 'one', label: 'One' },
				{ id: 'two', label: 'Two' },
			]}
			bind:value
			label="Panels" />
	</div>
	<TabPanel tabs="ex-panel" {value} class="panel">
		<span class="text-label text-muted-foreground">This panel is labelled by the “{value === 'one' ? 'One' : 'Two'}” tab, and is the next Tab stop after the row.</span>
	</TabPanel>
</div>

<style>
	:global(.panel) {
		padding: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--muted);
	}
</style>
