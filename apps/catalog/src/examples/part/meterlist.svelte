<!-- MeterList: aligned label / value / bar rows with a total. `graded` colours each bar by how high it is. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { MeterList, type MeterItem } from '@parasolui/ui/meter'
	import { Switch } from '@parasolui/ui/switch'

	const LABELS = ['Warmth', 'Weight', 'Grip', 'Volume', 'Polish']
	const SETS = [
		[82, 46, 71, 58, 12],
		[35, 90, 24, 66, 48],
		[55, 18, 96, 30, 74],
	]
	let set = $state(0)
	let graded = $state(true)
	const items = $derived<MeterItem[]>(LABELS.map((label, i) => ({ key: label, label, value: SETS[set][i] })))
</script>

<div class="flex max-w-md flex-col gap-3">
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<label class="flex items-center gap-2"><Switch bind:checked={graded} />Graded</label>
		<Button size="sm" variant="secondary" onclick={() => (set = (set + 1) % SETS.length)}>Next mug</Button>
	</div>
	<MeterList {items} max={100} {graded} hue="blue" total="Total" label="Scores" />
	<p class="text-label text-muted-foreground">Press Next mug: the bars move and the total follows. Turn Graded off and every bar takes the one `hue`.</p>
</div>
