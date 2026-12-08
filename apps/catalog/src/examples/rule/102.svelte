<!--
  Rule 102: one pop-up list, two ways. Don't: rows drawn by hand, their own fill (bg-muted), padding
  and corners. Do: the kit's menu surface and rows, the active one marked data-highlighted,
  so it wears the menu highlight every menu shares. ↑ ↓ move it in both.
-->
<script lang="ts">
	import { menuActionTextClass, menuItemClass, menuSurfaceClass } from '@parasolui/ui/components/menu/menu.variants'
	import Compare from '../../example/Compare.svelte'

	const items = ['Text', 'Heading 1', 'Heading 2', 'Bulleted list', 'Quote']
	let at = $state({ dont: 0, ok: 0 })
	function keys(key: 'dont' | 'ok', e: KeyboardEvent) {
		const n = items.length
		const next = { ArrowDown: (at[key] + 1) % n, ArrowUp: (at[key] + n - 1) % n, Home: 0, End: n - 1 }[e.key]
		if (next === undefined) return
		e.preventDefault()
		at[key] = next
	}
</script>

<Compare dontNote="Rows drawn by hand: their own fill, padding and corners, unlike every other menu, and they ignore the theme’s menu colors." okNote="The kit’s menu: the active row wears the menu highlight every menu shares. Focus the list and press ↑ ↓.">
	{#snippet dont()}
		<div class="hand" role="listbox" aria-label="Blocks, drawn by hand" tabindex="0" aria-activedescendant="r102-dont-{at.dont}" onkeydown={(e) => keys('dont', e)} data-testid="rule102-dont">
			{#each items as item, i (item)}
				<!-- menu-ok: the rule's Don't, drawn the wrong way on purpose -->
				<div id="r102-dont-{i}" role="option" aria-selected={i === at.dont} class="row {i === at.dont ? 'bg-muted text-foreground' : 'text-muted-foreground'}">{item}</div>
			{/each}
		</div>
	{/snippet}
	{#snippet ok()}
		<div class="w-56 {menuSurfaceClass} parasol-focus" data-slot="rule102-menu" data-parasol-menu="" role="listbox" aria-label="Blocks" tabindex="0" aria-activedescendant="r102-ok-{at.ok}" onkeydown={(e) => keys('ok', e)} data-testid="rule102-ok">
			{#each items as item, i (item)}
				<div id="r102-ok-{i}" role="option" aria-selected={i === at.ok} data-highlighted={i === at.ok ? '' : undefined} class="{menuItemClass} {menuActionTextClass}">{item}</div>
			{/each}
		</div>
	{/snippet}
</Compare>

<style>
	.hand {
		width: calc(var(--parasol-space-12) * 4.67);
		padding: var(--parasol-space-1);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-6);
		background: var(--popover);
	}
	.row {
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--parasol-radius-4);
	}
</style>
