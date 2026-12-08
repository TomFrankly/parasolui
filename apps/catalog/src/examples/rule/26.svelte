<!--
  Rule 26: the kit's ListSearch and ListPane are a combobox and its listbox. Beside them, what a
  screen reader is told, read from the page as you type and press the arrows.
-->
<script lang="ts">
	import { ListPane, ListRow, ListSearch } from '@parasolui/ui/desktop'
	import { tick } from 'svelte'

	const FRUIT = ['Apple', 'Apricot', 'Banana', 'Cherry', 'Grape', 'Lemon', 'Mango', 'Orange', 'Peach', 'Pear', 'Plum']
	const LIST_ID = 'r26-fruit'

	let query = $state('')
	let picked = $state<string | null>('Apple')
	const shown = $derived(FRUIT.filter((fruit) => fruit.toLowerCase().includes(query.trim().toLowerCase())))
	let pane = $state<ListPane<string> | null>(null)
	let input = $state<HTMLInputElement | null>(null)

	// Read back from the real elements, after each change has reached the page.
	let heard = $state({ field: '', list: '', active: '', row: '' })
	$effect(() => {
		void [shown, picked]
		const field = input
		if (!field) return
		void tick().then(() => {
			const list = document.getElementById(LIST_ID)
			const id = field.getAttribute('aria-activedescendant')
			const row = id ? document.getElementById(id) : null
			heard = {
				field: `role="${field.getAttribute('role')}" aria-controls="${field.getAttribute('aria-controls')}"`,
				list: list ? `role="${list.getAttribute('role')}"` : 'no list (nothing matches)',
				active: id ? `aria-activedescendant="${id}"` : 'no aria-activedescendant',
				row: row ? `${row.textContent?.trim()}: role="${row.getAttribute('role')}" aria-selected="${row.getAttribute('aria-selected')}"` : 'no active row',
			}
		})
	})
</script>

<div class="demo grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
	<div class="pane h-52">
		<ListSearch bind:value={query} bind:input placeholder="Search fruit" listId={LIST_ID} activeIndex={picked === null ? -1 : shown.indexOf(picked)} list={pane} shortcut={null} />
		<ListPane bind:this={pane} items={shown} key={(fruit) => fruit} bind:selected={picked} rowHeight="2rem" label="Fruit" listId={LIST_ID} {query} autoSelect>
			{#snippet row(fruit)}<ListRow title={fruit} />{/snippet}
			{#snippet empty()}<span class="none">No fruit matches.</span>{/snippet}
		</ListPane>
	</div>
	<div class="heard">
		<p class="leading-snug">Click the field, then press ↓ or type. The caret never leaves the field. This is what the page tells a screen reader:</p>
		<dl>
			<dt class="font-medium">The field</dt>
			<dd class="font-mono">{heard.field}</dd>
			<dd class="font-mono">{heard.active}</dd>
			<dt class="font-medium">The list</dt>
			<dd class="font-mono">{heard.list}</dd>
			<dt class="font-medium">The row it names</dt>
			<dd class="font-mono">{heard.row}</dd>
		</dl>
	</div>
</div>

<style>
	.demo {
		display: grid;
		gap: var(--parasol-space-4);
	}
	.pane {
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.none {
		padding: var(--parasol-space-2) var(--parasol-list-edge);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.heard {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		min-width: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	p {
		margin: 0;
		text-wrap: pretty;
	}
	dl {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		margin: 0;
	}
	dt {
		margin-top: var(--parasol-space-1);
		color: var(--foreground);
	}
	dd {
		margin: 0;
		font-size: var(--parasol-type-caption);
		overflow-wrap: anywhere;
	}
</style>
