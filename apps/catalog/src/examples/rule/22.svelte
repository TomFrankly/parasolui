<!--
  Rule 22: scroll each list to the bottom, then type "a". The home-made list keeps its scroll
  offset and the first match is above the view; the kit ListPane (given the `query`) goes back to
  the top.
-->
<script lang="ts">
	import { ListPane, ListRow, ListSearch } from '@parasolui/ui/desktop'
	import { listboxProps, optionProps } from '@parasolui/ui/listbox-combobox'
	import Compare from '../../example/Compare.svelte'

	const PLACES = [
		'Albania', 'Angola', 'Brazil', 'Canada', 'Chile', 'Cuba', 'Egypt', 'Finland', 'France', 'Germany', 'Ghana', 'Greece', 'Iceland', 'Ireland',
		'Italy', 'Japan', 'Jordan', 'Kenya', 'Lebanon', 'Mexico', 'Norway', 'Oman', 'Panama', 'Peru', 'Poland', 'Romania', 'Sudan', 'Uganda',
	]
	const matching = (text: string) => PLACES.filter((place) => place.toLowerCase().includes(text.trim().toLowerCase()))

	// A new query highlights the first match, on both sides. Only the scroll differs.
	let stayQuery = $state('')
	let stayPicked = $state<string | null>(null)
	const stayShown = $derived(matching(stayQuery))

	let query = $state('')
	let picked = $state<string | null>(null)
	const shown = $derived(matching(query))
	let pane = $state<ListPane<string> | null>(null)
</script>

<Compare
	dontNote="Scroll the list to the bottom, then type “a”. The list stays scrolled down. The first match is highlighted, but it is above the view."
	okNote="Scroll to the bottom, then type “a”. The list jumps back to its top, with the first match highlighted and in view. ↓ carries on from there."
>
	{#snippet dont()}
		<div class="pane h-48">
			<ListSearch
				bind:value={() => stayQuery, (text) => ((stayQuery = text), (stayPicked = text.trim() ? (matching(text)[0] ?? null) : null))}
				placeholder="Search countries"
				label="Search countries (list keeps its scroll)"
				listId="r22-stay"
				activeIndex={stayPicked === null ? -1 : stayShown.indexOf(stayPicked)}
				shortcut={null}
			/>
			<div class="list parasol-focus-inset" tabindex="-1" {...listboxProps({ id: 'r22-stay', label: 'Countries (list keeps its scroll)' })}>
				{#each stayShown as place, i (place)}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div class="row h-8" {...optionProps('r22-stay', i, { selected: place === stayPicked })} onclick={() => (stayPicked = place)}>{place}</div>
				{/each}
			</div>
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="pane h-48">
			<ListSearch
				bind:value={() => query, (text) => ((query = text), (picked = text.trim() ? (matching(text)[0] ?? null) : null))}
				placeholder="Search countries"
				listId="r22-top"
				activeIndex={picked === null ? -1 : shown.indexOf(picked)}
				list={pane}
				shortcut={null}
			/>
			<ListPane bind:this={pane} items={shown} key={(place) => place} bind:selected={picked} rowHeight="2rem" label="Countries" listId="r22-top" {query}>
				{#snippet row(place)}<ListRow title={place} />{/snippet}
				{#snippet empty()}<span class="none">No country matches.</span>{/snippet}
			</ListPane>
		</div>
	{/snippet}
</Compare>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	/* The same edges as the ListPane beside it. */
	.list {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding-inline: var(--parasol-list-edge);
	}
	.row {
		display: flex;
		align-items: center;
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		cursor: default;
		&:hover:not([aria-selected='true']) {
			background: var(--parasol-tint-hover);
		}
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.none {
		padding: var(--parasol-space-2) var(--parasol-list-edge);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
