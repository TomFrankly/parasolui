<!-- ListToolbar: drag the slider to narrow the list. The filter row fits itself (rule 58): short labels, icons only, then the switcher as a menu. It never wraps or clips. -->
<script lang="ts">
	import { BarButton, ListHeader, ListPane, ListRow, ListToolbar, SegmentedControl } from '@parasolui/ui/desktop'
	import { formatCount } from '@parasolui/ui/text'
	import { Slider } from '@parasolui/ui/slider'

	const TASKS = [
		{ id: '1', title: 'Write the launch post', done: false },
		{ id: '2', title: 'Book the venue', done: true },
		{ id: '3', title: 'Order the badges', done: false },
	]
	let width = $state(680)
	let step = $state(0)
	let show = $state('open')
	let selected = $state<string | null>('1')
	const SHOW = [
		{ value: 'open', label: 'Open tasks', short: 'Open', icon: 'lucide:circle' as const },
		{ value: 'done', label: 'Done tasks', short: 'Done', icon: 'lucide:circle-check' as const },
		{ value: 'all', label: 'All tasks', short: 'All', icon: 'lucide:list' as const },
	]
	const shown = $derived(TASKS.filter((t) => show === 'all' || t.done === (show === 'done')))
	const FORMS = ['Full labels', 'Short labels', 'Icons only', 'The switcher is a menu']
</script>

<div class="flex flex-col gap-2">
	<Slider type="single" bind:value={width} min={180} max={680} step={10} aria-label="Width of the list" />
	<div class="flex h-56 max-w-full flex-col overflow-hidden rounded-lg border border-border" style:width="{width}px" data-testid="listtoolbar-host">
		<ListHeader title="Tasks" count={formatCount(shown.length)} />
		<ListToolbar label="Task filters" bind:step>
			<SegmentedControl label="Show" bind:value={show} options={SHOW} />
			<BarButton icon="lucide:list-filter" label="More filters" short="Filters" />
			<BarButton icon="lucide:group" label="Group by status" short="Group" />
			{#snippet end()}<BarButton icon="lucide:arrow-down-up" label="Sort by date" short="Date" />{/snippet}
		</ListToolbar>
		<ListPane items={shown} key={(t) => t.id} bind:selected label="Tasks" rowHeight="2.25rem">
			{#snippet row(t)}<ListRow title={t.title} />{/snippet}
		</ListPane>
	</div>
	<p class="text-label text-muted-foreground">{width}px wide: {FORMS[step] ?? FORMS[3]}</p>
</div>
