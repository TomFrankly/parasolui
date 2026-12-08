<!-- Rule 56: click through the tabs. In bold the row's width changes with each pick (watch the end mark); with a fill it never does. -->
<script lang="ts">
	import Compare from '../../example/Compare.svelte'
	import { press } from '../../press'
	import Bold from './56.dont.svelte'

	const TABS = ['Overview', 'Activity', 'Members', 'Billing']
	let picked = $state('Overview')
</script>

<Compare dontNote="Selected is a heavier weight. Bold text is wider, so each pick moves the tabs after it: watch the mark at the end." okNote="Selected is a fill and a stronger text color. The weight never changes, so nothing moves.">
	{#snippet dont()}<Bold tabs={TABS} />{/snippet}
	{#snippet ok()}
		<div class="tabs" role="tablist" aria-label="Sections, selected with a fill">
			{#each TABS as tab (tab)}
				<div class="tab parasol-focus" role="tab" tabindex="0" aria-selected={tab === picked} {@attach press(() => (picked = tab))}>{tab}</div>
			{/each}
			<span class="mark" aria-hidden="true">▏</span>
		</div>
	{/snippet}
</Compare>

<style>
	.tabs {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
	}
	.tab {
		display: flex;
		align-items: center;
		height: var(--parasol-control-h-md);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
		cursor: pointer;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.mark {
		color: var(--subtle-foreground);
	}
</style>
