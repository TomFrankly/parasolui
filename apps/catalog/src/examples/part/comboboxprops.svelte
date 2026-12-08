<!--
  comboboxProps, listboxProps, optionProps, listKeyMove, moveIndex: a search field over a list
  of your own. Focus stays in the field; the readout shows what a screen reader is told.
-->
<script lang="ts">
	import { Input } from '@parasolui/ui/input'
	import { revealRow } from '@parasolui/ui/list-fade'
	import { comboboxProps, listKeyMove, listboxProps, moveIndex, optionId, optionProps } from '@parasolui/ui/listbox-combobox'
	import { pointerIntent } from '@parasolui/ui/pointer-intent'
	import { searchScrollsToTop } from '@parasolui/ui/search-scroll'
	import { tick } from 'svelte'

	const uid = $props.id()
	const listId = `${uid}-fruit`
	const FRUIT = ['Apple', 'Apricot', 'Banana', 'Blackberry', 'Cherry', 'Fig', 'Grape', 'Kiwi', 'Lemon', 'Mango', 'Melon', 'Orange', 'Peach', 'Pear', 'Plum']
	/** Out of season: in the list, but it can't be chosen, so the arrow keys step over it. */
	const OFF = new Set(['Cherry', 'Mango'])

	let query = $state('')
	let active = $state(0)
	let picked = $state<string | null>(null)
	let list = $state<HTMLElement | null>(null)
	const rows = $derived(FRUIT.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase())))
	const canPick = (i: number) => !OFF.has(rows[i] ?? '')

	$effect(() => {
		void query
		active = moveIndex(-1, 1, rows.length, { isSelectable: canPick })
	})

	function pick(i: number) {
		if (i >= 0 && canPick(i)) picked = rows[i] ?? null
	}
	async function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') return pick(active)
		const move = listKeyMove(event)
		if (move === null) return
		event.preventDefault()
		active = moveIndex(active, move, rows.length, { pageSize: 4, isSelectable: canPick })
		await tick()
		revealRow(list, document.getElementById(optionId(listId, active)))
	}
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-md items-start gap-3 sm:grid-cols-2">
		<div class="flex flex-col gap-1.5">
			<Input bind:value={query} placeholder="Find a fruit" {onkeydown} {...comboboxProps({ listId, activeIndex: active, label: 'Find a fruit' })} />
			<div bind:this={list} class="list h-36" {...listboxProps({ id: listId, label: 'Fruit' })} {@attach searchScrollsToTop(query)} {@attach pointerIntent({ resetOn: query, onhover: (row) => canPick(Number(row.dataset.index)) && (active = Number(row.dataset.index)) })}>
				{#each rows as name, i (name)}
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
					<div class="row h-7" data-index={i} {...optionProps(listId, i, { selected: i === active, disabled: !canPick(i), setsize: rows.length })} onclick={() => pick(i)}>
						{name}
						{#if !canPick(i)}<span class="text-caption">Out of season</span>{/if}
					</div>
				{/each}
			</div>
		</div>
		<div class="grid grid-cols-[auto_1fr] content-start gap-x-3 gap-y-1 text-label">
			<span class="text-muted-foreground">Focus</span><span>Stays in the field</span>
			<code>aria-activedescendant</code><code class="break-all">{active >= 0 ? optionId(listId, active) : 'none'}</code>
			<span class="text-muted-foreground">Active row</span><span>{active >= 0 ? `${rows[active]}, ${active + 1} of ${rows.length}` : 'None'}</span>
			<span class="text-muted-foreground">Picked</span><span>{picked ?? 'Nothing yet'}</span>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Click the field, then press ↓, ↑, Page Down and Enter, or type to filter. The arrows wrap at the ends and step over the two rows that can’t be chosen. Page Down moves four rows and stops at the end.</p>
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.row {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		cursor: default;
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
		&[aria-disabled='true'] {
			color: var(--subtle-foreground);
		}
	}
</style>
