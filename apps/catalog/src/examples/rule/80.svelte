<!-- Rule 80: a section picker whose menu closes on the pick, so the page it switched to shows at once. -->
<script lang="ts">
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { Button } from '@parasolui/ui/button'
	import Compare from '../../example/Compare.svelte'
	import StaysOpen from './80.dont.svelte'

	const SECTIONS = [
		{ id: 'shots', name: 'Shots' },
		{ id: 'clips', name: 'Clips' },
		{ id: 'games', name: 'Games' },
	]
	let section = $state('shots')
	const name = $derived(SECTIONS.find((s) => s.id === section)?.name ?? '')
</script>

<Compare dontNote="The menu stays open over the page after the pick, so the page it switched to is hidden until another click." okNote="The menu closes on the pick, so the page it switched to shows at once.">
	{#snippet dont()}<StaysOpen />{/snippet}
	{#snippet ok()}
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
							<DropdownMenu.RadioItem value={s.id} closeOnSelect>{s.name}</DropdownMenu.RadioItem>
						{/each}
					</DropdownMenu.RadioGroup>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
			<p class="page">The {name} page</p>
		</div>
	{/snippet}
</Compare>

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
