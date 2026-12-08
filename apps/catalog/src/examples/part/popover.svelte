<!-- Popover: floating content on a button, here a few view options that apply as you change them. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { SettingRow } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import * as Popover from '@parasolui/ui/popover'
	import { Switch } from '@parasolui/ui/switch'

	let thumbnails = $state(true)
	let tags = $state(true)
	let dates = $state(false)
	const showing = $derived([thumbnails && 'thumbnails', tags && 'tags', dates && 'dates'].filter(Boolean).join(', ') || 'titles only')
</script>

<div class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center gap-3">
		<Popover.Root>
			<Popover.Trigger>
				{#snippet child({ props })}
					<Button {...props} size="sm" variant="secondary"><ParasolIcon name="lucide:eye" />View options</Button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content align="start">
				<Popover.Header>
					<Popover.Title>View options</Popover.Title>
					<Popover.Description>What each row of the list shows.</Popover.Description>
				</Popover.Header>
				<div class="flex flex-col">
					<SettingRow label="Thumbnails"><Switch bind:checked={thumbnails} aria-label="Thumbnails" /></SettingRow>
					<SettingRow label="Tags"><Switch bind:checked={tags} aria-label="Tags" /></SettingRow>
					<SettingRow label="Dates"><Switch bind:checked={dates} aria-label="Dates" /></SettingRow>
				</div>
			</Popover.Content>
		</Popover.Root>
		<span class="readout">Rows show: {showing}.</span>
	</div>
	<p class="caption">Open it and flip a switch: it stays open while you work in it. Esc or a click outside closes it, and focus goes back to the button.</p>
</div>

<style>
	.readout {
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
