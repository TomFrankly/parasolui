<!-- ContextMenu: a page's blocks, one menu for all of them. Right-click a block, press ⇧F10 on it, or use its grip; the rows come from the action registry, with a Turn into submenu. -->
<script lang="ts">
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { ActionRegistry } from '@parasolui/ui/actions'
	import ParasolIcon from '@parasolui/ui/icon.svelte'

	type Block = { id: number; kind: 'Text' | 'Heading' | 'To-do'; text: string }
	let blocks = $state<Block[]>([
		{ id: 1, kind: 'Heading', text: 'Trip to the coast' },
		{ id: 2, kind: 'Text', text: 'Leave early to miss the traffic on the bridge.' },
		{ id: 3, kind: 'To-do', text: 'Pack the folding chairs' },
	])
	let next = 4
	let target = $state<number | undefined>()
	let last = $state('nothing yet')
	let pinned = $state<number[]>([])

	const block = () => blocks.find((b) => b.id === target)
	const name = (b: Block | undefined) => (b ? `“${b.text.slice(0, 24)}${b.text.length > 24 ? '…' : ''}”` : '')

	const actions = new ActionRegistry().register(
		{
			id: 'block.duplicate',
			label: 'Duplicate',
			icon: 'lucide:copy',
			keys: ['Mod+D'],
			run: () => {
				const b = block()
				if (!b) return
				blocks.splice(blocks.indexOf(b) + 1, 0, { ...b, id: next++ })
				last = `Duplicated ${name(b)}`
			},
		},
		{
			id: 'block.moveUp',
			label: 'Move up',
			icon: 'lucide:arrow-up',
			keys: ['Mod+Shift+ArrowUp'],
			enabled: () => blocks.findIndex((b) => b.id === target) > 0,
			run: () => {
				const i = blocks.findIndex((b) => b.id === target)
				const [b] = blocks.splice(i, 1)
				blocks.splice(i - 1, 0, b!)
				last = `Moved ${name(b)} up`
			},
		},
		{
			id: 'block.delete',
			label: 'Delete',
			icon: 'lucide:trash-2',
			keys: ['Delete'],
			enabled: () => blocks.length > 1,
			run: () => {
				const b = block()
				blocks = blocks.filter((x) => x.id !== target)
				last = `Deleted ${name(b)}`
			},
		},
	)

	const KINDS: Block['kind'][] = ['Text', 'Heading', 'To-do']
</script>

<div class="flex flex-col gap-2">
	<ContextMenu.Root bind:value={() => target, (v) => (target = v as number | undefined)}>
		<div class="page" role="list" aria-label="Page blocks">
			{#each blocks as b (b.id)}
				<ContextMenu.Trigger value={b.id}>
					{#snippet child({ props })}
						<div {...props} class="block" role="listitem" data-kind={b.kind} data-testid="block-{b.id}">
							<ContextMenu.Grip label="Block menu" value={b.id} />
							<span class="text">{b.text}</span>
							{#if pinned.includes(b.id)}<ParasolIcon name="lucide:pin" class="pin" aria-label="Pinned" />{/if}
						</div>
					{/snippet}
				</ContextMenu.Trigger>
			{/each}
		</div>
		<ContextMenu.Content class="min-w-56" data-testid="block-menu">
			<ContextMenu.Actions {actions} ids={['block.duplicate', 'block.moveUp']} />
			<ContextMenu.Sub>
				<ContextMenu.SubTrigger><ParasolIcon name="lucide:repeat-2" />Turn into</ContextMenu.SubTrigger>
				<ContextMenu.SubContent>
					{#each KINDS as kind (kind)}
						<ContextMenu.Item
							onSelect={() => {
								const b = block()
								if (b) b.kind = kind
								last = `Turned ${name(b)} into ${kind}`
							}}>{kind}</ContextMenu.Item
						>
					{/each}
				</ContextMenu.SubContent>
			</ContextMenu.Sub>
			<ContextMenu.CheckboxItem
				checked={target !== undefined && pinned.includes(target)}
				onCheckedChange={(on) => {
					if (target === undefined) return
					pinned = on ? [...pinned, target] : pinned.filter((id) => id !== target)
				}}><ParasolIcon name="lucide:pin" />Pinned</ContextMenu.CheckboxItem
			>
			<ContextMenu.Separator />
			<ContextMenu.Actions {actions} ids={['block.delete']} danger={['block.delete']} />
		</ContextMenu.Content>
	</ContextMenu.Root>
	<span class="readout" data-testid="last">Last action: {last}.</span>
	<p class="caption">Right-click a block, or focus its grip and press ↵ or ⇧F10. ↑ ↓ walk the rows, → opens Turn into, Esc closes and puts focus back.</p>
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		max-width: calc(var(--parasol-space-12) * 9);
	}
	.block {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1-5);
		padding: var(--parasol-space-1) var(--parasol-space-2) var(--parasol-space-1) var(--parasol-space-0-5);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
	}
	.block:hover,
	.block[data-state='open'] {
		background: var(--parasol-tint-hover);
	}
	/* The grip shows on hover, keyboard focus and while its menu is open (rule 25's pairing). */
	.block :global([data-slot='context-menu-grip']) {
		opacity: 0;
	}
	.block:hover :global([data-slot='context-menu-grip']),
	.block:focus-within :global([data-slot='context-menu-grip']),
	.block[data-state='open'] :global([data-slot='context-menu-grip']) {
		opacity: 1;
	}
	.block :global(.pin) {
		margin-left: auto;
		color: var(--muted-foreground);
	}
	.block[data-kind='Heading'] .text {
		font-size: var(--parasol-type-page-h3);
	}
	.block[data-kind='To-do'] .text::before {
		content: '☐ ';
	}
	.readout {
		font-size: var(--parasol-type-body);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
