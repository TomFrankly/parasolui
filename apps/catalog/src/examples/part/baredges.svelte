<!--
  barEdges: four bars stacked at the top of a page (a Notice bar, PageHeader, PageTabs and a data
  view's toolbar) share one left edge and one right edge: each bar's first glyph and its last
  control end on the bar gutter, with no CSS of the page's own. The ghost buttons' and tabs' fills
  hang out past it. Count shows the Open view tab, the page's Orders tab and the Inbox tab holding a
  count's room while it loads (a placeholder, then the number): each tab is as wide loading as
  with one or two figures, and its name says the number once it's known ("Orders, 12"). In the second stack the header starts and ends with a
  Select: a control that draws its box at rest lines up by its box, so its border sits on the edge.
-->
<script lang="ts" module>
	export const also = ['part:tabcount']
</script>

<script lang="ts">
	import { MemorySource, PageTabs, ViewHost, type SavedViews } from '@parasolui/views'
	import { makeView, type Field } from '@parasolui/views/core'
	import { Button } from '@parasolui/ui/button'
	import { BarButton, PageHeader, SegmentedControl, shellTooltip } from '@parasolui/ui/desktop'
	import { Notice } from '@parasolui/ui/notice'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Select from '@parasolui/ui/select'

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
	/** The count the tabs show: null while it loads. */
	const counted = $derived(shown === 'wait' ? null : Number(shown))
	let folder = $state('inbox')
	const AUDIENCES = [
		{ value: 'everyone', label: 'Everyone' },
		{ value: 'trial', label: 'Trial users' },
	]
	let audience = $state('everyone')
	const SORTS = [
		{ value: 'newest', label: 'Newest' },
		{ value: 'oldest', label: 'Oldest' },
	]
	let sort = $state('newest')
	const labelOf = (list: { value: string; label: string }[], v: string) => list.find((o) => o.value === v)?.label ?? ''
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
		<PageTabs {tabs} value={tab} onchange={(id) => (tab = id)} count={(t) => (t.id === 'orders' ? counted : undefined)} />
		<div class="view"><ViewHost {source} {view} {views} paneId="example-bar-edges" viewSettings={false} onnew={() => {}} newLabel="New order" /></div>
	</div>
	<div class="stack overflow-hidden rounded-lg border border-border" data-testid="select-stack">
		<Notice variant="bar" tone="info" icon="lucide:info">Sending to a list of 1,204 people.</Notice>
		<PageHeader title="Spring update" level={2}>
			{#snippet leading()}
				<Select.Root type="single" bind:value={audience}>
					<Select.Trigger size="sm" aria-label="Send to">{labelOf(AUDIENCES, audience)}</Select.Trigger>
					<Select.Content>{#each AUDIENCES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}</Select.Content>
				</Select.Root>
			{/snippet}
			{#snippet actions()}
				<Select.Root type="single" bind:value={sort}>
					<Select.Trigger size="sm" aria-label="Sort">{labelOf(SORTS, sort)}</Select.Trigger>
					<Select.Content>{#each SORTS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}</Select.Content>
				</Select.Root>
			{/snippet}
		</PageHeader>
	</div>
	<div class="flex items-center gap-2 text-label">Count <SegmentedControl bind:value={shown} options={COUNTS} label="Count" /></div>
	<div data-testid="folder-tabs"><SegmentedControl kind="tabs" bind:value={folder} label="Folders" options={[{ value: 'inbox', label: 'Inbox', icon: 'lucide:inbox', count: counted }, { value: 'sent', label: 'Sent', icon: 'lucide:send' }]} /></div>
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
