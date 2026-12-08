<!-- Survives 200% text: the page's text at 100, 150 or 200%, as Chrome's font size setting makes it, over a narrow detail pane. -->
<script lang="ts">
	import { DetailFields, ListRow, SegmentedControl, SettingRow } from '@parasolui/ui/desktop'
	import { Switch } from '@parasolui/ui/switch'
	import { Tag } from '@parasolui/ui/tag'

	let size = $state('100')
	let sync = $state(true)
	// The whole page's text, as the browser setting does it (rem is the root's size); put back on leaving.
	$effect(() => {
		const root = document.documentElement
		root.style.fontSize = size === '100' ? '' : `${size}%`
		return () => {
			root.style.fontSize = ''
		}
	})
</script>

<div class="flex flex-col gap-3">
	<SegmentedControl
		bind:value={size}
		label="Text size"
		options={[
			{ value: '100', label: '100%' },
			{ value: '150', label: '150%' },
			{ value: '200', label: '200%' },
		]}
	/>
	<div class="pane rounded-lg border border-border p-3">
		<ListRow title="Quarterly planning notes" meta="Mar 4">
			{#snippet sub()}<Tag hue="blue" label="Work" size="sm" /><Tag hue="green" label="Shared" size="sm" />{/snippet}
		</ListRow>
		<DetailFields
			title="Properties"
			fields={[
				{ label: 'Owner', value: 'Priya Shah' },
				{ label: 'Last edited', value: 'Yesterday at 16:40' },
				{ label: 'Location', value: 'Team space / Planning / 2027' },
			]}
		/>
		<SettingRow label="Sync this page"><Switch bind:checked={sync} aria-label="Sync this page" /></SettingRow>
	</div>
	<p class="caption">
		Pick 200%: the row's title wraps and its date drops under it, each property's value moves under its name, and the switch moves under its
		label, so nothing is cut off and no lines run into each other. At 100% the pane looks as it always has.
	</p>
</div>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		/* A pane that stays one width while the text grows, as a detail pane does: a share of the window, not rem. */
		inline-size: min(100%, 30vw);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
