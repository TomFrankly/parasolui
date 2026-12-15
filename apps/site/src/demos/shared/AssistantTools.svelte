<!--
  The line under an assistant's input (ChatComposer's `tools`): the model switcher, a menu of
  check boxes for what the assistant may read or use (Context in the help desk, Tools in the Chat
  demo), and the context ring at the end. The demos' replies are scripted: the model changes the
  name shown, and the switches change which steps a reply shows and how full the ring is.

    <AssistantTools bind:model bind:on sources={CONTEXT} menu="Context" heading="Context for this chat" used={tokens} />
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { ChatContextMeter } from '@parasolui/ui/chat'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon, type IconName } from '@parasolui/ui/icon'
	import { MODELS, modelOf, type ModelId, type Source } from './assistant'

	let {
		model = $bindable(),
		on = $bindable(),
		sources,
		menu,
		icon,
		heading,
		tip,
		used,
	}: {
		/** The model picked. */
		model: ModelId
		/** Which sources are on, by id. */
		on: Record<string, boolean>
		/** The menu's rows, in order. */
		sources: Source[]
		/** The menu button's word ("Context", "Tools"). */
		menu: string
		/** The menu button's icon. */
		icon: IconName
		/** The menu's heading ("Context for this chat"). */
		heading: string
		/** The menu button's tooltip ("What the assistant can read"). */
		tip: string
		/** About how many tokens the chat holds now, for the ring. */
		used: number
	} = $props()

	const picked = $derived(modelOf(model))
	const count = $derived(sources.filter((s) => on[s.id]).length)
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="ghost" size="sm" class="min-w-0 justify-start font-normal" aria-label="Model: {picked.name}" data-testid="assistant-model" {@attach shellTooltip('Model')}>
				<ParasolIcon name="lucide:sparkles" class="size-3.5" />
				<span class="truncate">{picked.short}</span>
				<ParasolIcon name="lucide:chevron-down" data-icon="inline-end" class="text-muted-foreground" />
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content side="top" align="start">
		<DropdownMenu.Label>Model</DropdownMenu.Label>
		<DropdownMenu.RadioGroup bind:value={model}>
			{#each MODELS as m (m.id)}<DropdownMenu.RadioItem value={m.id}>{m.name}</DropdownMenu.RadioItem>{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>
<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="ghost" size="sm" class="min-w-0 font-normal" aria-label="{menu}: {count} of {sources.length} on" data-testid="assistant-sources" {@attach shellTooltip(tip)}>
				<ParasolIcon name={icon} class="size-3.5" />
				<span class="truncate">{menu}</span>
				<ParasolIcon name="lucide:chevron-down" data-icon="inline-end" class="text-muted-foreground" />
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content side="top" align="start">
		<DropdownMenu.Label>{heading}</DropdownMenu.Label>
		{#each sources as s (s.id)}
			<DropdownMenu.CheckboxItem bind:checked={() => !!on[s.id], (v) => (on = { ...on, [s.id]: v })}>
				<ParasolIcon name={s.icon as IconName} />{s.label}
			</DropdownMenu.CheckboxItem>
		{/each}
	</DropdownMenu.Content>
</DropdownMenu.Root>
<span class="flex-1"></span>
<ChatContextMeter {used} limit={picked.window} approximate />
