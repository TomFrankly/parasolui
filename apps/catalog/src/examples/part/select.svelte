<script lang="ts">
	import { Label } from '@parasolui/ui/label'
	import * as Select from '@parasolui/ui/select'

	const uid = $props.id()
	const STATUSES = [
		{ id: 'todo', label: 'To do', off: false },
		{ id: 'doing', label: 'In progress', off: false },
		{ id: 'review', label: 'In review', off: false },
		{ id: 'done', label: 'Done', off: false },
		{ id: 'archived', label: 'Archived', off: true, description: 'Only the board’s owners can archive' },
	]
	let status = $state('doing')
	const label = (id: string) => STATUSES.find((s) => s.id === id)?.label ?? 'Pick a status'
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-4">
		<div class="flex flex-col gap-1.5">
			<Label for="{uid}-status">Status</Label>
			<Select.Root type="single" bind:value={status}>
				<Select.Trigger id="{uid}-status" class="w-44">{label(status)}</Select.Trigger>
				<Select.Content>
					{#each STATUSES as s (s.id)}<Select.Item value={s.id} label={s.label} disabled={s.off} description={s.description} />{/each}
				</Select.Content>
			</Select.Root>
		</div>
		<div class="flex flex-col gap-1.5">
			<Label for="{uid}-small">Small</Label>
			<Select.Root type="single" bind:value={status}>
				<Select.Trigger id="{uid}-small" size="sm">{label(status)}</Select.Trigger>
				<Select.Content>
					{#each STATUSES as s (s.id)}<Select.Item value={s.id} label={s.label} disabled={s.off} />{/each}
				</Select.Content>
			</Select.Root>
		</div>
		<div class="flex flex-col gap-1.5">
			<Label for="{uid}-locked">Locked</Label>
			<Select.Root type="single" value={status} disabled>
				<Select.Trigger id="{uid}-locked">{label(status)}</Select.Trigger>
				<Select.Content>
					{#each STATUSES as s (s.id)}<Select.Item value={s.id} label={s.label} />{/each}
				</Select.Content>
			</Select.Root>
		</div>
	</div>
	<p class="text-label text-muted-foreground">
		Status: {label(status)}. Open a menu and pick, with the pointer or with the arrow keys and Enter. All three show the same value; the third is disabled. In the first, Archived can't be chosen, and its `description` says why.
	</p>
</div>
