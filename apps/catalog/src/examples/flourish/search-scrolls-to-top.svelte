<!-- Search scrolls to the top: a searchable list. The switch attaches the kit's real searchScrollsToTop to it, or leaves it off. -->
<script lang="ts">
	import { Input } from '@parasolui/ui/input'
	import { searchScrollsToTop } from '@parasolui/ui/list'
	import { scrollStop } from '@parasolui/ui/desktop'
	import { Switch } from '@parasolui/ui/switch'

	const FRUIT = ['Apple', 'Apricot', 'Avocado', 'Banana', 'Blackberry', 'Blackcurrant', 'Blood orange', 'Cantaloupe', 'Cranberry', 'Date', 'Dragon fruit', 'Grape', 'Grapefruit', 'Guava', 'Jackfruit', 'Kumquat', 'Mandarin', 'Mango', 'Nectarine', 'Orange', 'Papaya', 'Passion fruit', 'Peach', 'Pear', 'Pineapple', 'Pomegranate', 'Raspberry', 'Satsuma', 'Starfruit', 'Strawberry', 'Tamarind', 'Tangerine', 'Watermelon']
	let on = $state(true)
	let query = $state('')
	const matches = $derived(FRUIT.filter((name) => name.toLowerCase().includes(query.trim().toLowerCase())))
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Search scrolls to the top" />Search scrolls to the top</label>
	<div class="flex max-w-xs flex-col gap-2">
		<Input bind:value={query} placeholder="Search fruit" aria-label="Search fruit" />
		<div class="list h-40 rounded-lg border border-border parasol-focus-inset" role="list" aria-label="Fruit" {@attach on ? searchScrollsToTop(query) : undefined} {@attach scrollStop()}>
			{#each matches as name, i (name)}
				<div class="row" role="listitem" data-first={i === 0 || undefined}>{name}</div>
			{:else}
				<div class="none">No fruit matches.</div>
			{/each}
		</div>
	</div>
	<p class="caption">
		Scroll the list to its end, then type “a” in the field. On, the list jumps back to the top, where the first match is. Off, it stays
		scrolled and the first match is somewhere above. Kit lists with a search always do this. This list attaches the real
		<code>searchScrollsToTop</code> only while the switch is on.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.list {
		display: flex;
		flex-direction: column;
		padding: var(--parasol-space-1);
		overflow-y: auto;
		overscroll-behavior-y: none;
	}
	.row {
		display: flex;
		flex: none;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		&[data-first] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	.none {
		padding: var(--parasol-space-2);
		font-size: var(--parasol-type-label);
		color: var(--subtle-foreground);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
