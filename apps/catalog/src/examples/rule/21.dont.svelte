<!-- Rule 21 broken on purpose: a menu whose rows take :hover and mouseenter from a pointer that never moved. -->
<script lang="ts">
	let { items, onpick }: { items: string[]; onpick: () => void } = $props()
	let active = $state(0)
	let list = $state<HTMLElement | null>(null)
	$effect(() => list?.focus())

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') active = (active + 1) % items.length
		else if (event.key === 'ArrowUp') active = (active - 1 + items.length) % items.length
		else if (event.key === 'Enter' || event.key === 'Escape') onpick()
		else return
		event.preventDefault()
	}
</script>

<div bind:this={list} class="menu" role="listbox" tabindex="0" aria-label="Actions (hover takes rows at once)" {onkeydown} onblur={onpick}>
	{#each items as item, i (item)}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<div class="row" role="option" tabindex="-1" aria-selected={i === active} data-active={i === active || undefined} onclick={onpick}>{item}</div>
	{/each}
</div>

<style>
	.menu {
		display: flex;
		flex-direction: column;
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--shadow-parasol-lg);
		outline: none;
	}
	.row {
		display: flex;
		align-items: center;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		cursor: default;
	}
	.row[data-active],
	.row:hover {
		background: var(--parasol-tint-active);
	}
</style>
