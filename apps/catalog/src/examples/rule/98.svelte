<!--
  Rule 98: the top of a task's page, beside its view. Don't: a settings panel's measures, 12px in
  from the edge, an 18px title, a caption-sized Properties heading and 28px rows packed together.
  Do: a page's room, a tenth of the width at the sides, a 30px bold title, Properties at body size
  and rows a row tall with 2 between.
-->
<script lang="ts">
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'

	const PROPS = [
		['lucide:circle-dot', 'Status', 'To do'],
		['lucide:flag', 'Priority', 'P2 · Soon'],
		['lucide:calendar', 'Added', 'Nov 22, 2026'],
	]
</script>

{#snippet page(key: 'dont' | 'ok')}
	<div class="page {key}" data-testid="rule98-{key === 'ok' ? 'ok' : 'dont'}">
		<p class="title {key === 'ok' ? 'font-bold' : 'font-semibold'}">Brew a better mug</p>
		<p class="fold" class:font-medium={key === 'ok'}><ParasolIcon name="lucide:chevron-down" class="size-4" />Properties</p>
		<dl>
			{#each PROPS as [icon, name, value] (name)}
				<dt><ParasolIcon name={icon} class="size-3.5" />{name}</dt>
				<dd>{value}</dd>
			{/each}
		</dl>
	</div>
{/snippet}

<Compare dontNote="A settings panel’s measures: cramped at the sides, a small title, a footnote-sized Properties heading, rows packed together." okNote="A page’s room: a tenth of the width at each side, a 30 bold title, Properties at body size, rows a row tall.">
	{#snippet dont()}{@render page('dont')}{/snippet}
	{#snippet ok()}{@render page('ok')}{/snippet}
</Compare>

<style>
	.page {
		container-type: inline-size;
		width: 100%;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.title {
		margin: 0;
		color: var(--foreground);
	}
	.fold {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		margin: 0;
		color: var(--subtle-foreground);
	}
	dl {
		display: grid;
		grid-template-columns: minmax(calc(var(--parasol-space-12) + var(--parasol-space-8)), 40%) 1fr;
		column-gap: var(--parasol-gap);
		margin: 0;
	}
	dt,
	dd {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		margin: 0;
	}
	dt {
		color: var(--muted-foreground);
	}
	.dont {
		padding: var(--parasol-space-3);
	}
	.dont .title {
		font-size: var(--parasol-type-heading);
	}
	.dont .fold {
		font-size: var(--parasol-type-caption);
	}
	.dont :is(dt, dd) {
		min-height: var(--parasol-space-7);
		font-size: var(--parasol-type-label);
	}
	.ok {
		padding: var(--parasol-space-8) clamp(var(--parasol-space-6), 10cqi, calc(var(--parasol-space-12) * 2));
	}
	.ok .title {
		margin-bottom: var(--parasol-space-5);
		font-size: var(--parasol-type-page-h1);
		line-height: var(--parasol-leading-page-heading);
	}
	.ok .fold {
		min-height: var(--parasol-control-h-sm);
		margin-bottom: var(--parasol-space-1);
		font-size: var(--parasol-type-body);
	}
	.ok dl {
		row-gap: var(--parasol-space-0-5);
	}
	.ok :is(dt, dd) {
		min-height: var(--parasol-row-h);
		font-size: var(--parasol-type-body);
	}
</style>
