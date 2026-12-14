<script lang="ts">
	import { Checkbox } from '@parasolui/ui/checkbox'
	import { Label } from '@parasolui/ui/label'

	const uid = $props.id()
	let picked = $state<Record<string, boolean>>({ Titles: true, Highlights: false, Notes: false })
	const names = Object.keys(picked)
	const count = $derived(names.filter((n) => picked[n]).length)
	const setAll = (on: boolean) => {
		for (const n of names) picked[n] = on
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex items-center gap-2">
		<Checkbox
			id="{uid}-all"
			checked={count === names.length}
			indeterminate={count > 0 && count < names.length}
			onCheckedChange={(on) => setAll(on)}
		/>
		<Label for="{uid}-all">Export everything</Label>
	</div>
	<div class="flex flex-col gap-2 pl-6">
		{#each names as name, i (name)}
			<div class="flex items-center gap-2">
				<Checkbox id="{uid}-{i}" bind:checked={picked[name]} />
				<Label for="{uid}-{i}">{name}</Label>
			</div>
		{/each}
		<div class="flex items-center gap-2">
			<Checkbox id="{uid}-off" disabled />
			<Label for="{uid}-off">Comments (none yet)</Label>
		</div>
	</div>
	<p class="mt-1 text-label text-muted-foreground">
		Exporting: {count === 0 ? 'nothing' : names.filter((n) => picked[n]).join(', ')}. Tick some boxes: the top one shows a dash when only some are ticked.
	</p>
</div>
