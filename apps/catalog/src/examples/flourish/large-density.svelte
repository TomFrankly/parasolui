<!-- Large density: the same toolbar and rows at Desktop and at Large, where icon-only toolbar buttons show their labels. -->
<script lang="ts">
	import { BAR_STEPS, BarButton, ListRow, SegmentedControl, SettingRow, provideBarStep } from '@parasolui/ui/desktop'
	import { fitBar } from '@parasolui/ui/fit-bar'
	import { Switch } from '@parasolui/ui/switch'

	let density = $state('desktop')
	let step = $state(0)
	let sync = $state(true)
	provideBarStep(() => step)
</script>

<div class="flex flex-col gap-3">
	<SegmentedControl
		bind:value={density}
		label="Density"
		options={[
			{ value: 'desktop', label: 'Desktop' },
			{ value: 'large', label: 'Large' },
		]}
	/>
	<div class="pane rounded-lg border border-border" data-parasol-density={density}>
		<div class="bar" data-step={step} {@attach fitBar({ steps: BAR_STEPS, step: () => step, set: (n) => (step = n) })}>
			<BarButton icon="lucide:list-filter" label="Filter" labels="hide" />
			<BarButton icon="lucide:arrow-up-down" label="Sort" labels="hide" />
			<BarButton icon="lucide:link" label="Copy link" short="Link" />
			<BarButton icon="lucide:plus" label="New page" short="New" variant="default" primary class="ms-auto" />
		</div>
		<ListRow title="Quarterly planning notes" meta="Mar 4" />
		<SettingRow label="Sync this page"><Switch bind:checked={sync} aria-label="Sync this page" /></SettingRow>
	</div>
	<p class="caption">
		At Large, controls and rows are a step bigger and the toolbar's icon-only buttons (Filter, Sort) show their labels. They go back to
		icons only if the bar runs out of room.
	</p>
</div>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-gap);
		padding: var(--parasol-inset);
		font-size: var(--parasol-type-body);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		overflow: hidden;
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
