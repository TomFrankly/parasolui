<!-- The MeterItem type and gradedHue: the slider sets a value, and the hue `graded` picks for it shows. -->
<script lang="ts">
	import { Meter, MeterList, gradedHue, type MeterItem } from '@parasolui/ui/meter'
	import { Slider } from '@parasolui/ui/slider'
	import { Tag } from '@parasolui/ui/tag'
	import Code from '../../example/Code.svelte'

	const MAX = 100
	let value = $state(36)
	const hue = $derived(gradedHue(value, MAX))
	const items = $derived<MeterItem[]>([
		{ key: 'grip', label: 'Grip', value },
		{ key: 'warmth', label: 'Warmth', value: 82 },
	])

	const CODE = `import { MeterList, gradedHue, type MeterItem } from '@parasolui/ui/meter'

const items: MeterItem[] = [
	{ key: 'grip', label: 'Grip', value: 36 },
	{ key: 'warmth', label: 'Warmth', value: 82 },
]

gradedHue(36, 100) // 'yellow'

<MeterList {items} max={100} graded label="Scores" />`
</script>

<div class="flex max-w-md flex-col gap-3">
	<Code code={CODE} />

	<div class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
		<span class="text-label text-muted-foreground">Grip</span>
		<Slider type="single" bind:value min={0} max={MAX} aria-label="Grip" />
	</div>
	<div class="flex items-center gap-3">
		<span class="tabular-nums">gradedHue({value}, {MAX})</span>
		<Tag {hue} label={hue} />
		<Meter {value} max={MAX} label="Grip" {hue} />
	</div>
	<MeterList {items} max={MAX} graded label="Scores" />

	<p class="text-label text-muted-foreground">Drag the slider through the range. The hue steps at 20, 32, 40 and 51 percent: red, orange, yellow, green, then teal.</p>
</div>
