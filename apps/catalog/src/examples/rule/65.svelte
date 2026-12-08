<!-- Rule 65: the same settings rows with segmented switchers, and with the dropdown and the Switch. -->
<script lang="ts">
	import { SegmentedControl, SettingRow } from '@parasolui/ui/desktop'
	import * as Select from '@parasolui/ui/select'
	import { Switch } from '@parasolui/ui/switch'
	import Compare from '../../example/Compare.svelte'

	const TIME = [
		{ value: '12', label: '12-hour' },
		{ value: '24', label: '24-hour' },
	]
	const EFFECTS = [
		{ value: 'off', label: 'Off' },
		{ value: 'subtle', label: 'Subtle' },
		{ value: 'full', label: 'Full' },
	]
	let time = $state('12')
	let effects = $state('subtle')
	let sounds = $state(true)
</script>

{#snippet dropdown(name: string, options: { value: string; label: string }[], get: () => string, set: (v: string) => void)}
	<Select.Root type="single" bind:value={get, set}>
		<Select.Trigger size="sm" aria-label={name}>{options.find((o) => o.value === get())?.label}</Select.Trigger>
		<Select.Content align="end">
			{#each options as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
		</Select.Content>
	</Select.Root>
{/snippet}

<Compare dontNote="Each row that picks from options has a switcher. Rows crowd as options grow, and Sounds uses one for plain on and off." okNote="Rows that pick from options use the same dropdown. On and off is the Switch. Change one: both sides share the values.">
	{#snippet dont()}
		<div class="rows">
			<SettingRow label="Time"><SegmentedControl bind:value={time} label="Time format" options={TIME} /></SettingRow>
			<SettingRow label="Effects"><SegmentedControl bind:value={effects} label="Effects" options={EFFECTS} /></SettingRow>
			<SettingRow label="Sounds"><SegmentedControl bind:value={() => (sounds ? 'on' : 'off'), (v) => (sounds = v === 'on')} label="Sounds" options={[{ value: 'on', label: 'On' }, { value: 'off', label: 'Off' }]} /></SettingRow>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="rows">
			<SettingRow label="Time">{@render dropdown('Time format', TIME, () => time, (v) => (time = v))}</SettingRow>
			<SettingRow label="Effects">{@render dropdown('Effects', EFFECTS, () => effects, (v) => (effects = v))}</SettingRow>
			<SettingRow label="Sounds"><Switch bind:checked={sounds} aria-label="Sounds" /></SettingRow>
		</div>
	{/snippet}
</Compare>

<style>
	.rows {
		display: flex;
		flex-direction: column;
		font-size: var(--parasol-type-body);
	}
</style>
