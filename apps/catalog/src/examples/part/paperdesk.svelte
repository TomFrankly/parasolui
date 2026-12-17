<!-- PaperDesk: Paper mode's desk behind a page, a color or a painting that can move, tuned by motionSettings. PaperBackgroundField picks it in the picture picker. The sheet is any element marked data-parasol-paper-sheet inside a data-parasol-paper box. In the Hacker theme the desk turns green and the sheet keeps its ink. -->
<script module lang="ts">
	export const also = ['part:paperbackgroundfield']
</script>

<script lang="ts">
	import { PaperPicker } from '@parasolui/ui/writing'
	import { PaperBackgroundField, PaperDesk, PAPER_DESK_DEFAULT_COLOR, paperBackground } from '@parasolui/ui/paper'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import { Slider } from '@parasolui/ui/slider'

	let color = $state(PAPER_DESK_DEFAULT_COLOR)
	let image = $state<string | null>('painting-a-marine')
	let motion = $state(true)
	let sepia = $state(false)
	let hacker = $state(false)
	let intensity = $state(0.6)
	const bg = $derived(image ? (paperBackground(image) ?? null) : null)
</script>

<div class="flex flex-col gap-4">
	<div class="relative h-80 overflow-hidden rounded-lg border" class:ui-lab-hacker={hacker} data-parasol-paper>
		<PaperDesk {color} image={bg} {motion} motionSettings={{ intensity }} />
		<div class="relative mx-auto my-8 max-w-md p-8" data-parasol-paper-sheet data-parasol-paper-tone={sepia ? 'sepia' : 'white'}>
			<h2 class="text-heading-sm font-semibold">Loomings</h2>
			<p>Call me Ishmael. Some years ago, never mind how long precisely, I thought I would sail about a little and see the watery part of the world.</p>
		</div>
	</div>
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<Label class="flex items-center gap-2"><Switch bind:checked={motion} disabled={!image} />Motion</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={sepia} />Sepia</Label>
		<Label class="flex items-center gap-2"><Switch bind:checked={hacker} />Hacker theme</Label>
		<PaperBackgroundField desk={{ color, image }} onpick={(d) => ((color = d.color), (image = d.image))} />
		<span class="flex w-48 max-w-full items-center gap-2">Intensity <Slider type="single" bind:value={intensity} min={0} max={1} step={0.01} disabled={!image || !motion} aria-label="Intensity" /></span>
	</div>
	<PaperPicker bind:color bind:image />
</div>
