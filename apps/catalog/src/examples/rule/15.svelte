<!-- Rule 15: the kit DropdownMenu with a submenu. The counter shows that the dismissing click does nothing else. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	const TYPES = ['Capture', 'Highlight', 'Bookmark']
	let type = $state('Capture')
	let last = $state('nothing yet')
	let clicks = $state(0)
</script>

<div class="stage">
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} size="sm" variant="secondary"><ParasolIcon name="lucide:ellipsis" />Flow</Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content>
			<DropdownMenu.Item onSelect={() => (last = 'Rename')}>Rename</DropdownMenu.Item>
			<DropdownMenu.Sub>
				<DropdownMenu.SubTrigger>Flow type</DropdownMenu.SubTrigger>
				<DropdownMenu.SubContent>
					{#each TYPES as t (t)}
						<DropdownMenu.Item onSelect={() => ((type = t), (last = `Flow type: ${t}`))}>{t}</DropdownMenu.Item>
					{/each}
				</DropdownMenu.SubContent>
			</DropdownMenu.Sub>
			<DropdownMenu.Sub>
				<DropdownMenu.SubTrigger>Move to</DropdownMenu.SubTrigger>
				<DropdownMenu.SubContent>
					<DropdownMenu.Item onSelect={() => (last = 'Move to Work')}>Work</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => (last = 'Move to Personal')}>Personal</DropdownMenu.Item>
				</DropdownMenu.SubContent>
			</DropdownMenu.Sub>
			<DropdownMenu.Item onSelect={() => (last = 'Duplicate')}>Duplicate</DropdownMenu.Item>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
	<Button size="sm" variant="outline" onclick={() => clicks++}>Clicked {clicks} times</Button>
</div>
<p class="readout">Flow type: {type}. Last action: {last}.</p>
<ul class="steps leading-snug">
	<li>Open the menu and point at “Flow type”: nothing opens. Click it (or press → or Enter).</li>
	<li>Point at “Move to”, at other rows, off the menu: the submenu stays, and “Move to” doesn’t take over.</li>
	<li>Click a row of the first menu: only the submenu closes, and the row doesn’t run.</li>
	<li>Open the submenu again and click the counter button: the whole menu closes and the count stays.</li>
	<li>Escape closes the submenu, then the menu. ← closes the submenu.</li>
</ul>

<style>
	.stage {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.readout {
		margin: var(--parasol-space-3) 0 0;
		font-size: var(--parasol-type-body);
	}
	.steps {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		margin: var(--parasol-space-2) 0 0;
		padding: 0 0 0 var(--parasol-space-4);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
