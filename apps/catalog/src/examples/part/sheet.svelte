<!-- Sheet: the surface Dialog from an edge. Pick the edge, then open it. -->
<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { Button } from '@parasolui/ui/button'
	import { SettingRow } from '@parasolui/ui/desktop'
	import * as Sheet from '@parasolui/ui/sheet'
	import type { SheetSide } from '@parasolui/ui/sheet'
	import { Switch } from '@parasolui/ui/switch'

	const OPTIONS: { value: SheetSide; label: string }[] = [
		{ value: 'bottom', label: 'Bottom' },
		{ value: 'top', label: 'Top' },
		{ value: 'left', label: 'Left' },
		{ value: 'right', label: 'Right' },
	]
	let side = $state<SheetSide>('bottom')
	let open = $state(false)
	let unread = $state(true)
	let starred = $state(false)
	let applied = $state('No filters applied yet.')

	function apply() {
		const on = [unread && 'unread', starred && 'starred'].filter(Boolean)
		applied = on.length ? `Showing ${on.join(' and ')} messages.` : 'Showing every message.'
		open = false
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center gap-2">
		<label class="flex items-center gap-2 text-label">Edge
			<Select.Root type="single" bind:value={side}>
				<Select.Trigger size="sm" aria-label="Edge the sheet comes from">{OPTIONS.find((o) => o.value === side)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each OPTIONS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</label>
		<Button size="sm" onclick={() => (open = true)}>Open the sheet</Button>
	</div>
	<p class="readout">{applied}</p>
	<p class="caption">It slides in from the edge you picked, over the same scrim as a Dialog. Esc, Cancel or a click on the scrim closes it; ↵ applies.</p>
</div>

<Sheet.Root bind:open>
	<Sheet.Content {side}>
		<Sheet.Header>
			<Sheet.Title>Filter messages</Sheet.Title>
			<Sheet.Description>Only messages that match every filter are listed.</Sheet.Description>
		</Sheet.Header>
		<Sheet.Body>
			<SettingRow label="Unread only"><Switch bind:checked={unread} aria-label="Unread only" /></SettingRow>
			<SettingRow label="Starred only"><Switch bind:checked={starred} aria-label="Starred only" /></SettingRow>
		</Sheet.Body>
		<Sheet.Footer>
			<Sheet.Cancel>Cancel</Sheet.Cancel>
			<Sheet.Action onclick={apply}>Apply</Sheet.Action>
		</Sheet.Footer>
	</Sheet.Content>
</Sheet.Root>

<style>
	.readout {
		margin: 0;
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
