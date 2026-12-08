<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { Button } from '@parasolui/ui/button'
	import * as Card from '@parasolui/ui/card'
	import { StatusBadge } from '@parasolui/ui/desktop'

	const SIZES = [
		{ value: 'default', label: 'Default' },
		{ value: 'sm', label: 'Small' },
	]
	let size = $state('default')
	let seats = $state(3)
</script>

<div class="flex flex-col items-start gap-2">
	<label class="flex items-center gap-2 text-label">Size
		<Select.Root type="single" bind:value={size}>
			<Select.Trigger size="sm" aria-label="Card size">{SIZES.find((o) => o.value === size)?.label}</Select.Trigger>
			<Select.Content align="end">
				{#each SIZES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
			</Select.Content>
		</Select.Root>
	</label>
	<Card.Root size={size as 'default' | 'sm'} class="w-full max-w-sm">
		<Card.Header>
			<Card.Title>Team plan</Card.Title>
			<Card.Description>Billed monthly, per seat.</Card.Description>
			<Card.Action><StatusBadge tone="ok" label="Active" /></Card.Action>
		</Card.Header>
		<Card.Content>
			<span class="tabular-nums">{seats} seats in use.</span>
		</Card.Content>
		<Card.Footer class="gap-2">
			<Button size="sm" onclick={() => seats++}>Add a seat</Button>
			<Button size="sm" variant="ghost" disabled={seats <= 1} onclick={() => seats--}>Remove one</Button>
		</Card.Footer>
	</Card.Root>
	<p class="text-label text-muted-foreground">A header (title, description, an action at its end), content and a footer. Switch the size: the padding and the title step down together.</p>
</div>
