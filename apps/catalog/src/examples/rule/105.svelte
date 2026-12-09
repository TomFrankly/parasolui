<!--
  Rule 105: tabs that don't fit go into an "N more" menu. Don't: picking one there selects it but
  leaves the tabs as they were, so no tab shows where you are. Do: the picked view takes the last
  tab's place, selected, and the tab it replaced goes into the menu.
-->
<script lang="ts">
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'

	const VIEWS = ['Table', 'Gallery', 'List', 'Board', 'Favorites', 'By department']
	const ROOM = 3
	let state = $state({ dont: { order: [...VIEWS], on: 'Table' }, ok: { order: [...VIEWS], on: 'Table' } })

	function pick(side: 'dont' | 'ok', name: string) {
		const s = state[side]
		s.on = name
		if (side === 'dont' || s.order.indexOf(name) < ROOM) return
		const rest = s.order.filter((v) => v !== name)
		rest.splice(ROOM - 1, 0, name)
		s.order = rest
	}
</script>

{#snippet bar(side: 'dont' | 'ok')}
	{@const s = state[side]}
	<div class="bar" data-testid="rule105-{side}">
		{#each s.order.slice(0, ROOM) as v (v)}
			<!-- button-ok: a tab in a drawn mock-up of the view bar -->
			<button type="button" class="tab" class:on={s.on === v} aria-pressed={s.on === v} onclick={() => pick(side, v)}>{v}</button>
		{/each}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Button {...props} variant="ghost" size="sm" class="gap-1 px-2 font-normal text-muted-foreground" data-testid="rule105-{side}-more">{VIEWS.length - ROOM} more<ParasolIcon name="lucide:chevron-down" class="size-3 opacity-60" /></Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="start" class="min-w-40">
				<DropdownMenu.RadioGroup value={s.on}>
					{#each s.order.slice(ROOM) as v (v)}
						<DropdownMenu.RadioItem value={v} onSelect={() => pick(side, v)}>{v}</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</div>
{/snippet}

<Compare dontNote="Pick Board from “3 more”: it’s the current view, but no tab is selected, so the bar doesn’t say where you are." okNote="Pick Board from “3 more”: it takes List’s place as the last tab, selected, and List goes into the menu.">
	{#snippet dont()}{@render bar('dont')}{/snippet}
	{#snippet ok()}{@render bar('ok')}{/snippet}
</Compare>

<style>
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		width: 100%;
		padding: var(--parasol-space-1-5);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		font-size: var(--parasol-type-label);
	}
	.tab {
		height: var(--parasol-control-h-sm);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		white-space: nowrap;
	}
	.tab.on {
		background: var(--parasol-tint-active);
		color: var(--foreground);
	}
</style>
