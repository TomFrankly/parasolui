<!-- PageHeader: drag the slider to narrow the page. The title gives up its room first, then the actions step down on their own (rule 58): short labels, icons only, then the switcher as a menu. -->
<script lang="ts">
	import { BarButton, PageHeader, Prose, SegmentedControl, SettingRow, StatusBadge } from '@parasolui/ui/desktop'
	import { Slider } from '@parasolui/ui/slider'
	import { Switch } from '@parasolui/ui/switch'

	let phone = $state(false)
	let compact = $state(false)
	let taps = $state(0)
	let width = $state(640)
	let step = $state(0)
	let period = $state('month')
	const PERIODS = [
		{ value: 'month', label: 'Monthly', short: 'Month', icon: 'lucide:clock' as const },
		{ value: 'year', label: 'Yearly', short: 'Year', icon: 'lucide:calendar' as const },
	]
	const FORMS = ['Full labels', 'Short labels', 'Icons only', 'The switcher is a menu']
</script>

<div class="flex flex-col gap-2">
	<Slider type="single" bind:value={width} min={360} max={640} step={10} aria-label="Width of the page" />
	<div class="flex h-40 max-w-full flex-col overflow-hidden rounded-lg border border-border" style:width="{width}px" data-testid="pageheader-host">
		<PageHeader title="Billing" description="Plan, invoices and payment" level={2} {compact} onmenu={phone ? () => taps++ : undefined} bind:step>
			{#snippet meta()}<StatusBadge tone="ok" label="Paid" />{/snippet}
			{#snippet actions()}
				<SegmentedControl label="Billing period" bind:value={period} options={PERIODS} />
				<BarButton icon="lucide:download" label="Download invoices" short="Download" />
				<BarButton icon="lucide:sparkles" label="Upgrade" variant="default" primary />
			{/snippet}
		</PageHeader>
		<div class="p-4">
			<Prose tone="muted">{taps ? `The page would open its sidebar drawer here (pressed ${taps} times).` : 'The page’s content goes under the bar.'}</Prose>
		</div>
	</div>
	<p class="text-label text-muted-foreground">{width}px wide: {FORMS[step] ?? FORMS[3]}</p>
	<div class="flex flex-col">
		<SettingRow label="On a phone (onmenu)"><Switch bind:checked={phone} aria-label="On a phone" /></SettingRow>
		<SettingRow label="In a narrow side pane (compact)"><Switch bind:checked={compact} aria-label="Compact" /></SettingRow>
	</div>
	<p class="text-label text-muted-foreground">Turn on the first switch: the sidebar button shows before the title. The second swaps the page gutter for the smaller inset.</p>
</div>
