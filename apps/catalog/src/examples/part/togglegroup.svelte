<script lang="ts">
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Label } from '@parasolui/ui/label'
	import { ToggleGroup, ToggleGroupItem } from '@parasolui/ui/toggle-group'

	const uid = $props.id()
	let align = $state('left')
	let marks = $state<string[]>(['bold'])
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-6">
		<div class="flex flex-col gap-1.5">
			<Label id="{uid}-align">Align (one)</Label>
			<ToggleGroup type="single" bind:value={align} aria-labelledby="{uid}-align">
				<ToggleGroupItem value="left" aria-label="Left" {@attach shellTooltip('Left')}><ParasolIcon name="lucide:align-left" /></ToggleGroupItem>
				<ToggleGroupItem value="center" aria-label="Center" {@attach shellTooltip('Center')}><ParasolIcon name="lucide:align-center" /></ToggleGroupItem>
				<ToggleGroupItem value="right" aria-label="Right" {@attach shellTooltip('Right')}><ParasolIcon name="lucide:align-right" /></ToggleGroupItem>
			</ToggleGroup>
		</div>
		<div class="flex flex-col gap-1.5">
			<Label id="{uid}-marks">Marks (many)</Label>
			<ToggleGroup type="multiple" bind:value={marks} spacing={1} size="sm" aria-labelledby="{uid}-marks">
				<ToggleGroupItem value="bold"><ParasolIcon name="lucide:bold" />Bold</ToggleGroupItem>
				<ToggleGroupItem value="italic"><ParasolIcon name="lucide:italic" />Italic</ToggleGroupItem>
				<ToggleGroupItem value="underline" disabled><ParasolIcon name="lucide:underline" />Underline</ToggleGroupItem>
			</ToggleGroup>
		</div>
	</div>
	<p class="text-label text-muted-foreground">
		Align: {align || 'none'}. Marks: {marks.length ? marks.join(', ') : 'none'}. The first group holds one choice (click it again to clear it), the second holds any number. Arrow keys move between items; Underline is disabled.
	</p>
</div>
