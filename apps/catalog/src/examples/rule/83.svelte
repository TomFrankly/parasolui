<!-- Rule 83: a Cards panel's small settings as segmented switchers, and as dropdowns showing the value. -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import * as Select from '@parasolui/ui/select'
	import { Switch } from '@parasolui/ui/switch'
	import Compare from '../../example/Compare.svelte'

	const SIZES = [
		{ value: 's', label: 'Small' },
		{ value: 'm', label: 'Medium' },
		{ value: 'l', label: 'Large' },
	]
	const FITS = [
		{ value: 'cover', label: 'Fill' },
		{ value: 'contain', label: 'Fit' },
	]
	let sizeA = $state('m')
	let fitA = $state('cover')
	let sizeB = $state('m')
	let fitB = $state('cover')
	let names = $state(false)
</script>

<Compare dontNote="Each setting is a row of segments: it takes the panel's width for a choice made once, and an added option means a redesign." okNote="Each setting is a dropdown showing its value. On/off stays a switch. Open one.">
	{#snippet dont()}
		<div class="menu">
			<div class="line"><span class="name">Size</span><SegmentedControl bind:value={sizeA} label="Card size" options={SIZES} /></div>
			<div class="line"><span class="name">Fit</span><SegmentedControl bind:value={fitA} label="Cover fit" options={FITS} /></div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="menu">
			<div class="line">
				<span class="name">Size</span>
				<Select.Root type="single" bind:value={sizeB}>
					<Select.Trigger size="sm" aria-label="Card size">{SIZES.find((o) => o.value === sizeB)?.label}</Select.Trigger>
					<Select.Content align="end">
						{#each SIZES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
					</Select.Content>
				</Select.Root>
			</div>
			<div class="line">
				<span class="name">Fit</span>
				<Select.Root type="single" bind:value={fitB}>
					<Select.Trigger size="sm" aria-label="Cover fit">{FITS.find((o) => o.value === fitB)?.label}</Select.Trigger>
					<Select.Content align="end">
						{#each FITS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
					</Select.Content>
				</Select.Root>
			</div>
			<label class="line"><span class="name">Property names</span><Switch bind:checked={names} /></label>
		</div>
	{/snippet}
</Compare>

<style>
	.menu {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		width: 100%;
		max-width: calc(var(--parasol-space-12) * 6);
		padding: var(--parasol-space-2);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-sm);
	}
	.line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		min-height: var(--parasol-finger, 0px);
	}
	.name {
		font-size: var(--parasol-type-body);
	}
</style>
