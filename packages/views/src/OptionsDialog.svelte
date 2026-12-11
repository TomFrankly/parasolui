<!--
  A choice field's options: rename them, pick each one's color, put them in order, add and
  remove. Options can be put in groups (Notion's status groups: To-do, In progress, Complete),
  which a filter can test as a whole, and one option can be the default a new row starts with.
  Nothing changes until Save, which is one undo step; an option that's removed leaves the rows
  that had it.

  With no groups the options are one list. With groups each group is a section (its color, its
  name, Remove group) holding its options, each with a group picker to move it to another; options
  in no group come first. Saving puts the options in the order the editor shows them.
-->
<script lang="ts">
	import * as Dialog from '@parasolui/ui/dialog'
	import * as Popover from '@parasolui/ui/popover'
	import { HuePicker } from '@parasolui/ui/hue-picker'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import { Input } from '@parasolui/ui/input'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { HUES, type Hue } from '@parasolui/tokens/hues'
	import type { Choice, ChoiceGroup } from './core/model'
	import { newId } from './core/view'
	import type { ViewModel } from './view-model.svelte'
	import { panelField, quiet, quietIcon } from './parts/button-looks'
	import PanelPick from './toolbar/PanelPick.svelte'

	let {
		vm,
		container = null,
	}: {
		vm: ViewModel
		/** Draws the dialog inside this element instead of over the window (ViewHost's `container`). */
		container?: HTMLElement | null
	} = $props()

	const f = $derived(vm.optionsFor ? vm.field(vm.optionsFor) : undefined)
	let options = $state<Choice[]>([])
	let groups = $state<ChoiceGroup[]>([])
	let defaultOption = $state<string | null>(null)
	let list = $state<HTMLElement>()

	$effect(() => {
		if (!f) return
		options = structuredClone($state.snapshot(f.options ?? []))
		groups = structuredClone($state.snapshot(f.optionGroups ?? []))
		defaultOption = f.defaultOption ?? null
	})

	const removed = $derived(f ? (f.options ?? []).filter((o) => !options.some((x) => x.id === o.id)).length : 0)
	/** The group an option is in, if it's still one of the groups. */
	const groupOf = (o: Choice) => (o.group && groups.some((g) => g.id === o.group) ? o.group : undefined)
	/** The sections the editor shows: options in no group, then each group with its options. */
	const sections = $derived([{ group: undefined as ChoiceGroup | undefined, options: options.filter((o) => !groupOf(o)) }, ...groups.map((g) => ({ group: g as ChoiceGroup | undefined, options: options.filter((o) => groupOf(o) === g.id) }))])

	const NO_DEFAULT = { id: '', label: 'None' }
	const NO_GROUP = { id: '', label: 'No group' }

	/** Moves an option past its neighbor in the same section. */
	function move(o: Choice, by: number) {
		const mates = options.filter((x) => groupOf(x) === groupOf(o))
		const other = mates[mates.indexOf(o) + by]
		if (!other) return
		const i = options.indexOf(o)
		const j = options.indexOf(other)
		options[i] = other
		options[j] = o
	}
	function add(group?: string) {
		const o: Choice = { id: newId('opt'), label: '', hue: HUES.find((h) => !options.some((x) => x.hue === h)) ?? 'gray' }
		if (group) o.group = group
		options.push(o)
		queueMicrotask(() => list?.querySelector<HTMLInputElement>(`[data-option="${o.id}"] input`)?.focus())
	}
	function addGroup() {
		const g: ChoiceGroup = { id: newId('group'), label: '', hue: 'gray' }
		groups.push(g)
		queueMicrotask(() => list?.querySelector<HTMLInputElement>(`[data-group="${g.id}"] input`)?.focus())
	}
	/** Removes a group; its options stay, in no group. */
	function removeGroup(g: ChoiceGroup) {
		groups = groups.filter((x) => x.id !== g.id)
		for (const o of options) if (o.group === g.id) delete o.group
	}
	function moveGroup(i: number, by: number) {
		const to = i + by
		if (to < 0 || to >= groups.length) return
		const [g] = groups.splice(i, 1)
		groups.splice(to, 0, g)
	}
	function setGroup(o: Choice, id: string) {
		if (id) o.group = id
		else delete o.group
	}
	function save() {
		if (!f) return
		const keptGroups = groups.map((g) => ({ ...g, label: g.label.trim() })).filter((g) => g.label)
		const inGroup = (o: Choice) => (o.group && keptGroups.some((g) => g.id === o.group) ? o.group : undefined)
		// The options in the order the editor shows them: no group first, then group by group.
		const ordered = [...options.filter((o) => !inGroup(o)), ...keptGroups.flatMap((g) => options.filter((o) => inGroup(o) === g.id))]
		const kept = ordered
			.map((o) => {
				const { group: _, ...rest } = o
				const g = inGroup(o)
				return { ...rest, label: o.label.trim(), ...(g ? { group: g } : {}) }
			})
			.filter((o) => o.label)
		const def = defaultOption && kept.some((o) => o.id === defaultOption) ? defaultOption : undefined
		vm.source.updateField?.(f.id, { options: kept, optionGroups: keptGroups.length ? keptGroups : undefined, defaultOption: def })
		vm.tell(`Options of ${f.name} saved`)
		vm.optionsFor = null
	}
</script>

{#snippet hueButton(name: string, hue: Hue | undefined, set: (h: Hue) => void, testid: string)}
	<Popover.Root>
		<Popover.Trigger>
			{#snippet child({ props })}
				<Button {...props} variant="ghost" size="icon-sm" aria-label="Color of {name}" data-testid={testid} {@attach shellTooltip('Color')}>
					<span class="dv-dot" style:background="var(--parasol-hue-{hue ?? 'gray'})"></span>
				</Button>
			{/snippet}
		</Popover.Trigger>
		<Popover.Content align="start" class="w-auto p-2">
			<HuePicker label="Color of {name}" value={(hue ?? 'gray') as Hue} onchange={set} />
		</Popover.Content>
	</Popover.Root>
{/snippet}

{#snippet optionRow(o: Choice, at: number, of: number)}
	{@const n = options.indexOf(o)}
	{@const g = groups.find((x) => x.id === groupOf(o))}
	<li data-testid="option-row" data-option={o.id}>
		{@render hueButton(o.label || 'this option', o.hue, (h) => (o.hue = h), 'option-hue')}
		<Input class="{panelField} min-w-0 flex-1" bind:value={o.label} placeholder="Name" aria-label="Name of option {n + 1}" data-testid="option-name" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), at === of - 1 ? add(groupOf(o)) : save())} />
		{#if o.id === defaultOption}<span class="dv-badge" data-testid="option-default-badge">Default</span>{/if}
		{#if groups.length}
			<PanelPick items={[NO_GROUP, ...groups]} key={(x) => x.id} label={(x) => x.label || 'Untitled group'} search={false} selected={(x) => x.id === (groupOf(o) ?? '')} onSelect={(x) => setGroup(o, x.id)} listLabel="Groups" align="end">
				{#snippet button({ props })}
					<Button {...props} variant="ghost" size="icon-sm" class={quietIcon} aria-label="Group of {o.label || 'this option'}: {g?.label || 'No group'}" data-testid="option-group" {@attach shellTooltip('Move to group')}><ParasolIcon name="lucide:folder-input" class="size-4" /></Button>
				{/snippet}
			</PanelPick>
		{/if}
		<Button variant="ghost" size="icon-sm" class={quietIcon} aria-label="Move {o.label} up" disabled={at === 0} onclick={() => move(o, -1)} {@attach shellTooltip('Move up')}><ParasolIcon name="lucide:chevron-up" class="size-4" /></Button>
		<Button variant="ghost" size="icon-sm" class={quietIcon} aria-label="Move {o.label} down" disabled={at === of - 1} onclick={() => move(o, 1)} data-testid="option-down" {@attach shellTooltip('Move down')}><ParasolIcon name="lucide:chevron-down" class="size-4" /></Button>
		<Button variant="ghost" size="icon-sm" class={quietIcon} aria-label="Remove {o.label}" onclick={() => options.splice(n, 1)} data-testid="option-remove" {@attach shellTooltip('Remove')}><ParasolIcon name="lucide:trash-2" class="size-4" /></Button>
	</li>
{/snippet}

<Dialog.Root open={!!f} onOpenChange={(o) => !o && (vm.optionsFor = null)}>
	<Dialog.Content look="surface" size="md" growCard={false} {container} data-testid="options-dialog">
		{#if f}
			{@const def = options.find((o) => o.id === defaultOption)}
			<Dialog.Header>
				<Dialog.Title>Options: {f.name}</Dialog.Title>
				<Dialog.Description>Rename, recolor, reorder and group. The order here is the order of groups and board columns.</Dialog.Description>
			</Dialog.Header>
			<Dialog.Body>
				<div class="dv-default">
					<span class="text-label text-muted-foreground">Default option</span>
					<PanelPick items={[NO_DEFAULT, ...options.filter((o) => o.label.trim())]} key={(o) => o.id} label={(o) => o.label} search={false} selected={(o) => o.id === (defaultOption ?? '')} onSelect={(o) => (defaultOption = o.id || null)} listLabel="Default option" name="Default option" value={def?.label.trim() || 'None'} testid="options-default" />
				</div>
				<div bind:this={list}>
					{#each sections as s (s.group?.id ?? '')}
						{#if s.group}
							{@const g = s.group}
							{@const gi = groups.indexOf(g)}
							<div class="dv-group" data-testid="group-row" data-group={g.id}>
								{@render hueButton(g.label || 'this group', g.hue, (h) => (g.hue = h), 'group-hue')}
								<Input class="{panelField} min-w-0 flex-1 font-medium" bind:value={g.label} placeholder="Group name" aria-label="Name of group {gi + 1}" data-testid="group-name" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), add(g.id))} />
								<Button variant="ghost" size="icon-sm" class={quietIcon} aria-label="Move group {g.label} up" disabled={gi === 0} onclick={() => moveGroup(gi, -1)} {@attach shellTooltip('Move up')}><ParasolIcon name="lucide:chevron-up" class="size-4" /></Button>
								<Button variant="ghost" size="icon-sm" class={quietIcon} aria-label="Move group {g.label} down" disabled={gi === groups.length - 1} onclick={() => moveGroup(gi, 1)} {@attach shellTooltip('Move down')}><ParasolIcon name="lucide:chevron-down" class="size-4" /></Button>
								<Button variant="ghost" size="icon-sm" class={quietIcon} aria-label="Remove group {g.label}" onclick={() => removeGroup(g)} data-testid="group-remove" {@attach shellTooltip('Remove group (its options stay)')}><ParasolIcon name="lucide:trash-2" class="size-4" /></Button>
							</div>
						{/if}
						{#if s.group || s.options.length || !groups.length}
							<ul class={['dv-options', s.group && 'dv-in-group']}>
								{#each s.options as o, i (o.id)}{@render optionRow(o, i, s.options.length)}{/each}
							</ul>
						{/if}
						{#if s.group}
							{@const id = s.group.id}
							<Button variant="ghost" size="sm" class="{quiet} dv-in-group" onclick={() => add(id)} data-testid="group-option-add"><ParasolIcon name="lucide:plus" class="size-4" />Add an option</Button>
						{/if}
					{/each}
				</div>
				{#if !options.length && !groups.length}<p class="text-label text-muted-foreground">No options yet.</p>{/if}
				<div class="mt-1 flex gap-1">
					{#if !groups.length}<Button variant="ghost" size="sm" class={quiet} onclick={() => add()} data-testid="option-add"><ParasolIcon name="lucide:plus" class="size-4" />Add an option</Button>{/if}
					<Button variant="ghost" size="sm" class={quiet} onclick={addGroup} data-testid="group-add"><ParasolIcon name="lucide:folder-plus" class="size-4" />Add a group</Button>
				</div>
				{#if removed}<p class="mt-2 text-label text-muted-foreground" role="status">{removed === 1 ? 'The removed option leaves' : `The ${removed} removed options leave`} the rows that had {removed === 1 ? 'it' : 'them'}.</p>{/if}
			</Dialog.Body>
			<Dialog.Footer>
				<Dialog.Cancel>Cancel</Dialog.Cancel>
				<Dialog.Action onclick={save} data-testid="options-save">Save</Dialog.Action>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<style>
	.dv-default {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		margin-block-end: var(--parasol-space-3);
	}
	.dv-options {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.dv-options li,
	.dv-group {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
	}
	.dv-group {
		margin-block-start: var(--parasol-space-3);
	}
	/* Options in a group sit under its name; the compound selector outranks .dv-options' margin. */
	.dv-options:global(.dv-in-group),
	:global(.dv-in-group) {
		margin-inline-start: var(--parasol-space-6);
	}
	.dv-badge {
		flex: none;
		padding-inline: var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-full);
		background: var(--muted);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	.dv-dot {
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		border-radius: var(--parasol-radius-full);
	}
</style>
