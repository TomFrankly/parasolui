<!--
  Rule 20: two lists of the months, five rows tall. Hold ↓ in each. One scrolls with
  scrollIntoView, so the selection sits flush on the bottom edge; the other is the kit ListPane,
  which keeps the next month peeking under an edge fade.
-->
<script lang="ts">
	import { ListPane, ListRow } from '@parasolui/ui/desktop'
	import { tick } from 'svelte'
	import Compare from '../../example/Compare.svelte'

	const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

	let flush = $state(0)
	let flushList = $state<HTMLElement | null>(null)
	let picked = $state<string | null>('January')

	async function onkeydown(event: KeyboardEvent) {
		const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
		if (!step) return
		event.preventDefault()
		flush = Math.max(0, Math.min(MONTHS.length - 1, flush + step))
		await tick()
		// The don't: the nearest edge is where the row stops, with nothing past it in view.
		flushList?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
	}
</script>

<Compare
	dontNote="Click the list, then hold ↓. From May on, the selected month sits on the bottom edge. Nothing says whether there is more below."
	okNote="Click the list, then hold ↓. The next month always shows under the selection, faded at the edge. At December the fade goes: that is the end. ↑ does the same at the top."
>
	{#snippet dont()}
		<div
			bind:this={flushList}
			class="list parasol-focus-inset max-h-40"
			role="listbox"
			tabindex="0"
			aria-label="Months, scrolled with scrollIntoView"
			aria-activedescendant="r20-flush-{flush}"
			{onkeydown}
		>
			{#each MONTHS as month, i (month)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<div class="row h-8" id="r20-flush-{i}" role="option" tabindex="-1" aria-selected={i === flush} onclick={() => (flush = i)}>{month}</div>
			{/each}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="pane h-40">
			<ListPane items={MONTHS} key={(month) => month} bind:selected={picked} rowHeight="2rem" label="Months, in a ListPane" listId="r20-peek">
				{#snippet row(month)}<ListRow title={month} />{/snippet}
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
	.list {
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.row {
		display: flex;
		flex: none;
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
</style>
