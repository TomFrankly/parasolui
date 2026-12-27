<!-- SettingRow: a label at the start and one control at the end, a dropdown or a switch; a badge, a setting that depends on the one above, one disabled with its reason, an info button after a name (`info`), and a long description. -->
<script lang="ts">
	import { SettingRow, shellTooltip } from '@parasolui/ui/desktop'
	import { Button } from '@parasolui/ui/button'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Select from '@parasolui/ui/select'
	import { Switch } from '@parasolui/ui/switch'

	let appearance = $state('auto')
	let density = $state('regular')
	let sounds = $state(true)
	let alerts = $state(false)
	let sync = $state(true)
	let confirm = $state(true)
	let spelling = $state(true)
	const APPEARANCES = [
		{ id: 'light', label: 'Light' },
		{ id: 'dark', label: 'Dark' },
		{ id: 'auto', label: 'Auto' },
	]
	const DENSITIES = [
		{ id: 'compact', label: 'Compact' },
		{ id: 'regular', label: 'Regular' },
		{ id: 'roomy', label: 'Roomy' },
	]
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-col">
		<SettingRow label="Appearance">
			<Select.Root type="single" bind:value={appearance}>
				<Select.Trigger size="sm" aria-label="Appearance">{APPEARANCES.find((d) => d.id === appearance)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each APPEARANCES as d (d.id)}<Select.Item value={d.id} label={d.label} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Density">
			<Select.Root type="single" bind:value={density}>
				<Select.Trigger size="sm" aria-label="Density">{DENSITIES.find((d) => d.id === density)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each DENSITIES as d (d.id)}<Select.Item value={d.id} label={d.label} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Play sounds" badge="New"><Switch bind:checked={sounds} aria-label="Play sounds" /></SettingRow>
		<SettingRow label="Sound for alerts" sub disabled={!sounds}><Switch bind:checked={alerts} aria-label="Sound for alerts" /></SettingRow>
		<SettingRow label="Confirm before deleting">
			{#snippet info()}<Button size="icon-xs" variant="ghost" class="text-muted-foreground" aria-label="About confirming" {@attach shellTooltip('Asks once before anything is deleted. Deleted items stay in Trash for 30 days either way.')}><ParasolIcon name="lucide:info" /></Button>{/snippet}
			<Switch bind:checked={confirm} aria-label="Confirm before deleting" />
		</SettingRow>
		<SettingRow label="Check spelling as you type" description="Underlines words it doesn't know in red. Right-click one for suggestions, or to add it to your dictionary so it's never marked again."><Switch bind:checked={spelling} aria-label="Check spelling as you type" /></SettingRow>
		<SettingRow label="Sync over cellular" disabled reason="Your admin turned this off"><Switch bind:checked={sync} aria-label="Sync over cellular" /></SettingRow>
	</div>
	<p class="text-label text-muted-foreground">Change each setting. Every row is one row tall, whatever its control, and the labels line up at the start. Turn off Play sounds: Sound for alerts, which depends on it, grays out. A long description wraps under its name and the switch stays beside it.</p>
</div>
