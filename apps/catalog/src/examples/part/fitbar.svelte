<!-- fitBar: drag the slider to narrow the bar. It takes the largest form that fits: labels, then icons, then a menu for the switcher. -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { Slider } from '@parasolui/ui/slider'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { fitBar } from '@parasolui/ui/toolbar'

	let step = $state(0)
	let width = $state(520)
	/** The bar's width as drawn: the slider's, or less where the page is narrower. */
	let drawn = $state(520)
	let mode = $state('table')
	const MODES = [
		{ value: 'table', label: 'Table', icon: 'lucide:table-2' as const },
		{ value: 'list', label: 'List', icon: 'lucide:list' as const },
		{ value: 'board', label: 'Board', icon: 'lucide:columns-2' as const },
	]
	const FORMS = ['Full labels', 'Icons only', 'The switcher is a menu']
</script>

<div class="flex flex-col gap-3">
	<Slider type="single" bind:value={width} min={200} max={520} step={10} aria-label="Width of the bar" />
	<div class="flex max-w-full items-center gap-2 overflow-hidden rounded-md border px-2 py-1.5" style:width="{width}px" bind:offsetWidth={drawn} data-testid="fitbar" data-step={step} {@attach fitBar({ steps: 2, step: () => step, set: (n) => (step = n) })}>
		<SegmentedControl label="Layout" bind:value={mode} options={MODES} labels={step >= 1 ? 'hide' : 'show'} collapsed={step >= 2} />
		<Button variant="ghost" size="sm" class="shrink-0 gap-1.5 font-normal" aria-label="Filter"><ParasolIcon name="lucide:list-filter" class="size-4" />{#if step < 1}Filter{/if}</Button>
		<Button variant="ghost" size="sm" class="shrink-0 gap-1.5 font-normal" aria-label="Sort"><ParasolIcon name="lucide:arrow-down-up" class="size-4" />{#if step < 1}Sort{/if}</Button>
		<Button size="sm" class="ms-auto shrink-0"><ParasolIcon name="lucide:plus" class="size-4" />{#if step < 1}New{/if}</Button>
	</div>
	<p class="text-label text-muted-foreground">{drawn}px wide: {FORMS[step]}</p>
</div>
