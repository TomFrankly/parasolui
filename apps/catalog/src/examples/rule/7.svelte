<!-- Rule 7: the same Tint setting in a menu-wide box, as segments that wrap and as a dropdown. -->
<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'

	const TINTS = [
		{ value: 'none', label: 'None' },
		{ value: 'sepia', label: 'Sepia' },
		{ value: 'paper', label: 'Paper' },
		{ value: 'night', label: 'Night' },
		{ value: 'solarized', label: 'Solarized' },
	]
	const WIDTHS = [
		{ value: 'narrow', label: 'Narrow' },
		{ value: 'wide', label: 'Wide' },
	]
	let tintA = $state('sepia')
	let tintB = $state('sepia')
	let width = $state('narrow')
</script>

<Compare dontNote="Five options with long names don’t fit the menu’s width, so the row breaks onto a second line." okNote="Both are dropdowns: one line at any width, whatever the options (rule 83). Open one.">
	{#snippet dont()}
		<div class="menu max-w-56">
			<span class="name">Tint</span>
			<div class="segs" role="radiogroup" aria-label="Tint, as segments">
				{#each TINTS as t (t.value)}
					<div class="seg font-medium parasol-focus-inset" role="radio" tabindex="0" aria-checked={t.value === tintA} {@attach press(() => (tintA = t.value))}>{t.label}</div>
				{/each}
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="menu max-w-56">
			<div class="line">
				<span class="name">Width</span>
				<Select.Root type="single" bind:value={width}>
					<Select.Trigger size="sm" aria-label="Width">{WIDTHS.find((w) => w.value === width)?.label}</Select.Trigger>
					<Select.Content align="end">
						{#each WIDTHS as w (w.value)}<Select.Item value={w.value} label={w.label} />{/each}
					</Select.Content>
				</Select.Root>
			</div>
			<div class="line">
				<span class="name">Tint</span>
				<Select.Root type="single" bind:value={tintB}>
					<Select.Trigger size="sm" aria-label="Tint">{TINTS.find((t) => t.value === tintB)?.label}</Select.Trigger>
					<Select.Content align="end">
						{#each TINTS as t (t.value)}<Select.Item value={t.value} label={t.label} />{/each}
					</Select.Content>
				</Select.Root>
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.menu {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		width: 100%;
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
	}
	.name {
		font-size: var(--parasol-type-body);
	}
	.segs {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1);
	}
	.seg {
		display: flex;
		align-items: center;
		height: var(--parasol-space-6);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		cursor: pointer;
		&:hover:not([aria-checked='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-checked='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
</style>
