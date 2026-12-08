<!-- Rule 80 broken on purpose: the section picker's menu stays open over the page after the pick. -->
<script lang="ts">
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Button } from '@parasolui/ui/button'

	const SECTIONS = [
		{ id: 'shots', name: 'Shots' },
		{ id: 'clips', name: 'Clips' },
		{ id: 'games', name: 'Games' },
	]
	let section = $state('shots')
	const name = $derived(SECTIONS.find((s) => s.id === section)?.name ?? '')
</script>

<div class="picker">
	<DropdownMenu.Root>
		<DropdownMenu.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="sm">Reference <span class="muted">{name}</span></Button>
			{/snippet}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content align="start">
			<DropdownMenu.RadioGroup value={section} onValueChange={(v) => v && (section = v)}>
				{#each SECTIONS as s (s.id)}
					<DropdownMenu.RadioItem value={s.id}>{s.name}</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
	<p class="page">The {name} page</p>
</div>

<style>
	.picker {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.muted {
		color: var(--muted-foreground);
	}
	.page {
		color: var(--muted-foreground);
		font-size: var(--parasol-type-body);
	}
</style>
