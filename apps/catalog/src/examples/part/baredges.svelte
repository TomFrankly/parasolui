<!--
  barEdges: four bars stacked at the top of a page (a Notice bar, PageHeader, PageTabs and a data
  view's toolbar) share one left edge and one right edge: each bar's first glyph and its last
  control end on the bar gutter, with no CSS of the page's own. The ghost buttons' and tabs' fills
  hang out past it. Count shows the Open tab holding a count's room while it loads: the tab is
  as wide loading as with one or two figures.
-->
<script lang="ts">
	import { MemorySource, PageTabs, ViewHost, type SavedViews } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'
	import { Button } from '@parasolui/ui/button'
	import { BarButton, PageHeader, SegmentedControl, shellTooltip } from '@parasolui/ui/desktop'
	import { Notice } from '@parasolui/ui/notice'
	import { ParasolIcon } from '@parasolui/ui/icon'

	const FIELDS: Field[] = [
		{ id: 'order', name: 'Order', type: 'text', primary: true },
		{ id: 'status', name: 'Status', type: 'choice', options: [{ id: 'open', label: 'Open', hue: 'blue' }, { id: 'shipped', label: 'Shipped', hue: 'green' }] },
	]
	const source = new MemorySource(FIELDS, [
		['SO-1042', 'open'],
		['SO-1041', 'shipped'],
		['SO-1040', 'open'],
	].map(([order, status], i) => ({ id: `o${i + 1}`, values: { order, status } })))
	const all = $state([
		makeView(FIELDS, { id: 'all', name: 'All orders', kind: 'list' }),
		makeView(FIELDS, { id: 'open', name: 'Open', kind: 'list', filters: [{ id: 'open-only', field: 'status', op: 'is', value: 'open' }] }),
	])
	let view = $state(all[0])
	/** The Open tab's count: loading, or a number of figures. */
	let shown = $state('2')
	const COUNTS = [
		{ value: 'wait', label: 'Loading' },
		{ value: '2', label: '2' },
		{ value: '12', label: '12' },
		{ value: '120', label: '120' },
	]
	const views: SavedViews = {
		get all() {
			return all
		},
		select: (id) => (view = all.find((v) => v.id === id) ?? view),
		// Null while it isn't known: the tab keeps a count's room.
		count: (v) => (v.id === 'open' ? (shown === 'wait' ? null : Number(shown)) : undefined),
	}
	const tabs = [
		{ id: 'content', kind: 'content' as const, name: 'Overview', icon: 'lucide:file-text' },
		{ id: 'orders', kind: 'relation' as const, name: 'Orders', icon: 'lucide:package' },
	]
	let tab = $state('orders')
</script>

<div class="flex flex-col gap-3">
	<div class="stack overflow-hidden rounded-lg border border-border" data-testid="bar-stack">
		<Notice variant="bar" tone="info" icon="lucide:info">
			Viewing a shared copy.
			{#snippet action()}<Button size="xs" variant="outline">Make a copy</Button>{/snippet}
		</Notice>
		<PageHeader title="Acme Corp" level={2}>
			{#snippet leading()}
				<Button variant="ghost" size="icon-sm" aria-label="Back" {@attach shellTooltip('Back')}><ParasolIcon name="lucide:chevron-left" class="size-4" /></Button>
			{/snippet}
			{#snippet actions()}
				<BarButton icon="lucide:share" label="Share" />
				<Button variant="ghost" size="icon-sm" aria-label="More actions" {@attach shellTooltip('More actions')}><ParasolIcon name="lucide:ellipsis" class="size-4" /></Button>
			{/snippet}
		</PageHeader>
		<PageTabs {tabs} value={tab} onchange={(id) => (tab = id)} />
		<div class="view"><ViewHost {source} {view} {views} paneId="example-bar-edges" viewSettings={false} onnew={() => {}} newLabel="New order" /></div>
	</div>
	<div class="flex items-center gap-2 text-label">Count <SegmentedControl bind:value={shown} options={COUNTS} label="Count" /></div>
</div>

<style>
	.stack {
		display: flex;
		flex-direction: column;
	}
	.view {
		display: flex;
		flex-direction: column;
		height: calc(var(--parasol-space-14) * 4);
	}
</style>
