<!-- Rule 80 broken on purpose: a section picker drawn with plain rows and its own check, set to stay open over the page after the pick. -->
<script lang="ts">
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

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
			{#each SECTIONS as s (s.id)}
				<DropdownMenu.Item closeOnSelect={false} onSelect={() => (section = s.id)}>{s.name}{#if s.id === section}<ParasolIcon name="lucide:check" class="ml-auto" />{/if}</DropdownMenu.Item>
			{/each}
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
