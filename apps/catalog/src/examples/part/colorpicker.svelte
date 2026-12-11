<!-- ColorPicker: any color as hex. Click a color to open its picker; drag in the field or the hue bar, or type a code. -->
<!-- palette-data: the example's caption and accent colors -->
<script module lang="ts">
	export const also = ['part:parsehex']
</script>

<script lang="ts">
	import { SettingRow } from '@parasolui/ui/desktop'
	import { ColorPicker } from '@parasolui/ui/color-picker'

	const presets = ['#ffffff', '#ffd400', '#00e5ff', '#7cff6b', '#ff5ca8', '#ff8a3d']
	let speakers = $state([
		{ name: 'Ana', color: '#ffd400' },
		{ name: 'Ben', color: '#00e5ff' },
		{ name: 'Cleo', color: '#ff5ca8' },
	])
	let accent = $state('#2563eb')
	let steps = $state(0)
</script>

<div class="flex flex-col gap-4">
	<div class="flex max-w-md flex-col">
		{#each speakers as s (s.name)}
			<SettingRow label={s.name}>
				<ColorPicker bind:value={s.color} label="{s.name}'s color" swatches={presets} onpickend={() => steps++} />
			</SettingRow>
		{/each}
		<SettingRow label="Accent"><ColorPicker bind:value={accent} look="swatch" label="Accent color" /></SettingRow>
	</div>
	<p class="text-label text-muted-foreground">
		Changes so far: {steps}. A drag, a burst of arrow keys, a typed code or a swatch counts as one, from onpickstart to onpickend, so an app can make one undo step of it. In the field, the arrows move saturation and brightness; in the hue bar, the hue (Shift for bigger steps).
	</p>
</div>
