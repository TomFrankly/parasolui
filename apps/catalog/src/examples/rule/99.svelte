<!--
  Rule 99: a table row's Open button, shown on hover. Don't: 20 tall with a 12 icon, easy to miss,
  and a miss selects the cell under it. Do: 24 tall with a 14 icon and 8 at each side.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import Compare from '../../example/Compare.svelte'
</script>

{#snippet row(key: 'dont' | 'ok')}
	<div class="row">
		<span class="name">Brew a better mug</span>
		<Button variant="outline" size="xs" class={key === 'ok' ? 'open h-6 gap-1.5 px-2 text-label font-medium text-muted-foreground' : 'open h-5 gap-1 px-1.5 text-label font-medium text-muted-foreground'} data-testid="rule99-{key}" {@attach shellTooltip({ text: 'Open beside the view', keys: '⌘↵' })}>
			<ParasolIcon name="lucide:panel-right-open" class={key === 'ok' ? 'size-3.5' : 'size-3'} />Open
		</Button>
	</div>
{/snippet}

<Compare dontNote="20 tall with a 12 icon: easy to miss, and a miss selects the cell under it." okNote="24 tall with a 14 icon and 8 at each side: WCAG 2.5.8’s minimum target.">
	{#snippet dont()}{@render row('dont')}{/snippet}
	{#snippet ok()}{@render row('ok')}{/snippet}
</Compare>

<style>
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		width: 100%;
		min-height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-1-5) 0 var(--parasol-space-2);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.row :global(.open) {
		flex: none;
		background: var(--background);
	}
</style>
