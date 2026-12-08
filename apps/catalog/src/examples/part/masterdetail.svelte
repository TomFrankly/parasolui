<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { DetailPanel, ListPane, ListRow, MasterDetail, Prose } from '@parasolui/ui/desktop'

	type Note = { id: string; title: string; date: string; text: string }
	const notes: Note[] = [
		{ id: 'a', title: 'Trip plan', date: 'Mar 4', text: 'Train on Friday at 9:40. Back on Sunday evening.' },
		{ id: 'b', title: 'Groceries', date: 'Mar 3', text: 'Oats, coffee, lemons, rice and something green.' },
		{ id: 'c', title: 'Book list', date: 'Feb 27', text: 'Two novels and one long history of the sea.' },
		{ id: 'd', title: 'Ideas', date: 'Feb 20', text: 'A list beside its detail, and one pane at a time when narrow.' },
	]

	const ROOMS = [
		{ value: 'wide', label: 'Wide' },
		{ value: 'narrow', label: 'Narrow' },
	]
	let room = $state<string>('wide')
	let open = $state(false)
	let stacked = $state(false)
	let size = $state(170)
	let selected = $state<string | null>('a')
	const index = $derived(Math.max(0, notes.findIndex((n) => n.id === selected)))
	const note = $derived(notes[index])

	function step(by: number) {
		const next = notes[index + by]
		if (next) selected = next.id
	}
</script>

<div class="flex flex-col gap-2">
	<label class="flex items-center gap-2 text-label">Room
		<Select.Root type="single" bind:value={room} onValueChange={() => (open = false)}>
			<Select.Trigger size="sm" aria-label="Room">{ROOMS.find((o) => o.value === room)?.label}</Select.Trigger>
			<Select.Content align="end">
				{#each ROOMS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
			</Select.Content>
		</Select.Root>
	</label>
	<div class="flex h-64 overflow-hidden rounded-lg border border-border {room === 'narrow' ? 'w-64' : 'w-full'}">
		<MasterDetail bind:open bind:stacked bind:size defaultSize={170} min={130} max={220} endMin={200} stackBelow={380} label="Notes list width">
			{#snippet list()}
				<ListPane items={notes} key={(n) => n.id} bind:selected label="Notes" rowHeight="2.25rem" autoSelect={!stacked} onopen={() => (open = true)}>
					{#snippet row(n)}<ListRow title={n.title} meta={n.date} />{/snippet}
				</ListPane>
			{/snippet}
			{#snippet detail()}
				<DetailPanel
					title={note.title}
					subtitle={note.date}
					compact
					backLabel="Notes"
					onback={stacked ? () => (open = false) : undefined}
					onprev={index > 0 ? () => step(-1) : undefined}
					onnext={index < notes.length - 1 ? () => step(1) : undefined}
				>
					<Prose>{note.text}</Prose>
				</DetailPanel>
			{/snippet}
		</MasterDetail>
	</div>
	<p class="text-label text-muted-foreground">
		{#if stacked}Stacked: click a note and the detail slides over the list. Back returns to it.{:else}Side by side: drag the divider, pick a note. Choose Narrow to see it stack.{/if}
		It follows its own width (<code>stackBelow</code>), not the window’s.
	</p>
</div>
