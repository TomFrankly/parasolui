<!-- BarButton in a bar of your own: fitBar measures the bar and provideBarStep hands its step to the kit parts in it, which step down on their own (rule 58). New row's `keys` show as key caps in its tooltip. -->
<script module lang="ts">
	export const also = ['part:bar-step']
</script>

<script lang="ts">
	import { BAR_STEPS, BarButton, SegmentedControl, provideBarStep } from '@parasolui/ui/desktop'
	import { fitBar } from '@parasolui/ui/toolbar'
	import { Slider } from '@parasolui/ui/slider'
	import { bindingKeys } from '@parasolui/ui/actions'
	import { isMacOs } from '@parasolui/ui/shortcut-keys'

	let width = $state(520)
	/** The bar's width as drawn: the slider's, or less where the page is narrower. */
	let drawn = $state(520)
	let step = $state(0)
	let mode = $state('table')
	provideBarStep(() => step)
	const MODES = [
		{ value: 'table', label: 'Table', icon: 'lucide:table-2' as const },
		{ value: 'board', label: 'Board', icon: 'lucide:columns-2' as const },
	]
	const FORMS = ['Full labels', 'Short labels', 'Icons only', 'The switcher is a menu']
</script>

<div class="flex flex-col gap-3">
	<Slider type="single" bind:value={width} min={180} max={520} step={10} aria-label="Width of the bar" />
	<div class="bar flex max-w-full items-center gap-2 overflow-hidden rounded-md border px-2 py-1.5" style:width="{width}px" bind:offsetWidth={drawn} data-testid="barbutton-bar" data-step={step} {@attach fitBar({ steps: BAR_STEPS, step: () => step, set: (n) => (step = n) })}>
		<SegmentedControl label="Layout" bind:value={mode} options={MODES} />
		<BarButton icon="lucide:list-filter" label="Filter rows" short="Filter" />
		<BarButton icon="lucide:link" label="Copy link" short="Link" />
		<BarButton icon="lucide:plus" label="New row" short="New" keys={bindingKeys('Mod+Alt+N', isMacOs())} variant="default" primary class="ms-auto" />
	</div>
	<p class="text-label text-muted-foreground">{drawn}px wide: {FORMS[step]}</p>
</div>
