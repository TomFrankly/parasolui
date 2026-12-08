<script lang="ts">
	import { Label } from '@parasolui/ui/label'
	import { RadioGroup, RadioGroupItem } from '@parasolui/ui/radio-group'

	const uid = $props.id()
	let density = $state('regular')
	const OPTIONS = [
		{ value: 'compact', label: 'Compact', off: false },
		{ value: 'regular', label: 'Regular', off: false },
		{ value: 'roomy', label: 'Roomy', off: false },
		{ value: 'custom', label: 'Custom (set by your team)', off: true },
	]
</script>

<div class="flex flex-col gap-3">
	<Label id="{uid}-name">Row density</Label>
	<RadioGroup bind:value={density} aria-labelledby="{uid}-name">
		{#each OPTIONS as option (option.value)}
			<div class="flex items-center gap-2">
				<RadioGroupItem id="{uid}-{option.value}" value={option.value} disabled={option.off} />
				<Label for="{uid}-{option.value}">{option.label}</Label>
			</div>
		{/each}
	</RadioGroup>
	<p class="text-label text-muted-foreground">
		Picked: {density}. Click one, or focus the group and use the arrow keys. The last option is disabled.
	</p>
</div>
