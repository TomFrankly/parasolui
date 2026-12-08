<!-- The kit Tooltip's own parts (Provider, Root, Trigger, Content). In a desktop app, use shellTooltip instead. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ShortcutKeys from '@parasolui/ui/ShortcutKeys.svelte'
	import * as Tooltip from '@parasolui/ui/tooltip'
	import { TOOLTIP_DELAY_MS, TOOLTIP_SKIP_DELAY_MS, tooltipKeysClass } from '@parasolui/ui/tooltip'

	const SIDES = ['top', 'right', 'bottom', 'left'] as const
</script>

<div class="flex flex-col gap-2">
	<Tooltip.Provider>
		<div class="flex flex-wrap items-center gap-2">
			{#each SIDES as side (side)}
				<Tooltip.Root>
					<Tooltip.Trigger>
						{#snippet child({ props })}
							<Button {...props} size="sm" variant="secondary" class="capitalize">{side}</Button>
						{/snippet}
					</Tooltip.Trigger>
					<Tooltip.Content {side}>Opens on the {side}</Tooltip.Content>
				</Tooltip.Root>
			{/each}
			<Tooltip.Root>
				<Tooltip.Trigger>
					{#snippet child({ props })}
						<Button {...props} size="sm" variant="secondary">With a shortcut</Button>
					{/snippet}
				</Tooltip.Trigger>
				<Tooltip.Content>
					Search
					<ShortcutKeys keys="⌘K" class={tooltipKeysClass} />
				</Tooltip.Content>
			</Tooltip.Root>
		</div>
	</Tooltip.Provider>
	<p class="caption">
		Rest on a button for {TOOLTIP_DELAY_MS}ms, or Tab to it. Then move along the row: the next one shows at once, for {TOOLTIP_SKIP_DELAY_MS}ms after one closes.
		One Provider around the buttons shares that timing.
	</p>
</div>

<style>
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
