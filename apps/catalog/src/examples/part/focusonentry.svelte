<!-- focusOnEntry: a list just opened has focus on its first row with no ring; the first key shows it (rule 32). -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { focusOnEntry, takeQuietFocus } from '@parasolui/ui/initial-focus'
	import { tick } from 'svelte'

	const rows = ['Inbox', 'Drafts', 'Archive', 'Trash']
	let shown = $state(false)
	let list = $state<HTMLElement | null>(null)

	async function open() {
		shown = true
		await tick()
		focusOnEntry(list?.querySelector<HTMLElement>('.row'))
	}
	function keys(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
		e.preventDefault()
		const here = e.target as HTMLElement
		// The first arrow only shows where focus is.
		if (takeQuietFocus(here)) return
		const all = [...(list?.querySelectorAll<HTMLElement>('.row') ?? [])]
		const at = all.indexOf(here)
		all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus()
	}
</script>

<div class="flex flex-col gap-2">
	<div><Button size="sm" variant="secondary" onclick={open}>{shown ? 'Open again' : 'Open the list'}</Button></div>
	{#if shown}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div class="list max-w-56" role="listbox" aria-label="Folders" tabindex="-1" bind:this={list} onkeydown={keys}>
			{#each rows as row (row)}
				<div class="row parasol-focus-inset" role="option" aria-selected="false" tabindex="-1">{row}</div>
			{/each}
		</div>
	{/if}
	<p class="caption">Open it with the keyboard: focus is on Inbox but nothing is lit until you press ↓, which shows the row; the next ↓ moves.</p>
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
		padding: var(--parasol-space-1);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
	}
	.row {
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
	}
	.row:focus-visible:not([data-quiet-focus]) {
		background: var(--parasol-tint-hover);
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
