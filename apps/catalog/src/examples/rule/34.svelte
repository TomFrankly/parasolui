<!--
  Rule 34: the same card and the same menu, once with a muted line of explanation under the
  title and under every option, once with names that read on their own and the rest in a tooltip.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@parasolui/ui/card'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Compare from '../../example/Compare.svelte'

	const OPTIONS = [
		{ id: 'open', vague: 'Automatic', says: 'Filled before you capture', clear: 'When workflow opens' },
		{ id: 'click', vague: 'Manual', says: 'Filled after you ask for it', clear: 'Only when I click' },
	]
	let picked = $state('open')
	const now = $derived(OPTIONS.find((o) => o.id === picked) ?? OPTIONS[0])
</script>

<Compare
	dontNote="A muted line explains the card, and another explains each option in the menu. Open it: two options take four lines."
	okNote="The title stands alone and the options are named for what they do. What is left to say sits in the info icon’s tooltip."
>
	{#snippet dont()}
		<Card size="sm">
			<CardHeader>
				<CardTitle>Scratchpad</CardTitle>
				<CardDescription>Notes, screenshots and page data, for any workflow</CardDescription>
			</CardHeader>
			<CardContent>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="secondary" size="sm">Fill: {now.vague}<ParasolIcon name="lucide:chevron-down" class="size-4" /></Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content>
						{#each OPTIONS as option (option.id)}
							<DropdownMenu.Item onSelect={() => (picked = option.id)}>
								<span class="two">
									<span>{option.vague}</span>
									<span class="says">{option.says}</span>
								</span>
							</DropdownMenu.Item>
						{/each}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</CardContent>
		</Card>
	{/snippet}
	{#snippet ok()}
		<Card size="sm">
			<CardHeader>
				<CardTitle>Scratchpad</CardTitle>
				<CardAction>
					<Button variant="ghost" size="icon-sm" aria-label="About the Scratchpad" {@attach shellTooltip('Notes, screenshots and page data, for any workflow')}>
						<ParasolIcon name="lucide:info" class="size-4" />
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button {...props} variant="secondary" size="sm">Fill: {now.clear}<ParasolIcon name="lucide:chevron-down" class="size-4" /></Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content>
						{#each OPTIONS as option (option.id)}
							<DropdownMenu.Item onSelect={() => (picked = option.id)}>{option.clear}</DropdownMenu.Item>
						{/each}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</CardContent>
		</Card>
	{/snippet}
</Compare>

<style>
	/* Broken: a second, muted line of explanation under the option's label. */
	.two {
		display: flex;
		flex-direction: column;
	}
	.says {
		font-size: var(--parasol-type-caption);
		color: var(--subtle-foreground);
	}
</style>
