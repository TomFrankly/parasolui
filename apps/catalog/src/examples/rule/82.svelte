<!-- Rule 82: a search popover whose picked scope and highlighted row are tints laid over it, so in a dark theme they sit lighter than the popover, never darker. The scopes are the kit SegmentedControl (no track). -->
<script lang="ts">
	import { SegmentedControl } from '@parasolui/ui/desktop'
	import { pointerIntent } from '@parasolui/ui/pointer-intent'
	const SCOPES = ['All', 'Levels', 'Pieces', 'Sound'].map((s) => ({ value: s, label: s }))
	const ROWS = ['Mocha · Demo', 'Editing · Tech playground', 'Ice · Demo']
	let scope = $state('All')
	let at = $state(0)
	let list = $state<HTMLElement | null>(null)

	// One Tab stop; ↑ ↓ Home End move the highlight (rule 30).
	function onkeydown(e: KeyboardEvent) {
		const last = ROWS.length - 1
		const next = { ArrowDown: Math.min(at + 1, last), ArrowUp: Math.max(at - 1, 0), Home: 0, End: last }[e.key]
		if (next === undefined) return
		e.preventDefault()
		at = next
		list?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus()
	}
	import Compare from '../../example/Compare.svelte'
	import StaysDark from './82.dont.svelte'
</script>

<Compare dontNote="The picked scope and the highlighted row use the page's fills, which in a dark theme sit darker than the popover." okNote="The picked scope and highlighted row are tints laid over the popover, so they sit lighter than it.">
	{#snippet dont()}<StaysDark />{/snippet}
	{#snippet ok()}
		<div class="pop" role="dialog" aria-label="Search">
			<SegmentedControl bind:value={scope} label="Scope" options={SCOPES} />
			<div role="listbox" aria-label="Results" bind:this={list} tabindex="-1" {onkeydown} {@attach pointerIntent({ onhover: (row) => (at = Number(row.dataset.index)) })}>
				{#each ROWS as r, i (r)}
					<button type="button" role="option" aria-selected={i === at} tabindex={i === at ? 0 : -1} class="row parasol-focus-inset" data-index={i} class:on={i === at}>{r}</button>
				{/each}
			</div>
		</div>
	{/snippet}
</Compare>

<style>
	.pop {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		inline-size: fit-content;
		padding: var(--parasol-space-2);
		border-radius: var(--radius-md);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-elevation-popover-ring, 0 0 0 1px var(--border));
	}
	/* Fills inside a raised surface are tints of the text colour, so they always lift above it. */
	.row {
		display: block;
		width: 100%;
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--radius-sm);
		text-align: left;
	}
	.row.on {
		background: var(--color-parasol-menu-highlight, var(--parasol-tint-hover));
	}
</style>
