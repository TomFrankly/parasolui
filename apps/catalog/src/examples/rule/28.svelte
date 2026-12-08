<!--
  Rule 28: filter the list. The count changes without focus moving, so it is said with announce(),
  once you stop typing. The box shows what the kit's live regions hold: what a screen reader hears.
-->
<script lang="ts">
	import { announce } from '@parasolui/ui/announce'
	import { Button } from '@parasolui/ui/button'
	import { Input } from '@parasolui/ui/input'

	const FILES = ['Budget 2026', 'Budget notes', 'Brand guide', 'Board deck', 'Offsite plan']
	let query = $state('')
	const found = $derived(FILES.filter((file) => file.toLowerCase().includes(query.trim().toLowerCase())))

	// Not on every keystroke: wait until the typing stops, then say the count once.
	let timer: ReturnType<typeof setTimeout> | undefined
	function oninput() {
		clearTimeout(timer)
		timer = setTimeout(() => announce(found.length === 1 ? '1 result' : `${found.length} results`), 400)
	}
	$effect(() => () => clearTimeout(timer))

	// The kit's two live regions, read as they change (the Toaster speaks through them too).
	let heard = $state<{ text: string; kind: string } | null>(null)
	let times = $state(0)
	$effect(() => {
		const watch = new MutationObserver((records) => {
			for (const record of records) {
				const el = record.target instanceof Element ? record.target : record.target.parentElement
				const region = el?.closest<HTMLElement>('[data-parasol-announcer]')
				const text = region?.textContent
				if (!region || !text) continue
				heard = { text, kind: region.dataset.parasolAnnouncer ?? 'polite' }
				times++
			}
		})
		watch.observe(document.body, { childList: true, subtree: true, characterData: true })
		return () => watch.disconnect()
	})
</script>

<div class="demo">
	<div class="bar">
		<Input bind:value={query} {oninput} placeholder="Filter files by name" aria-label="Filter files by name" />
		<Button size="sm" variant="secondary" onclick={() => announce('Couldn’t save Budget 2026', { assertive: true })}>Fail a save</Button>
	</div>
	<ul class="files">
		{#each found as file (file)}<li>{file}</li>{:else}<li class="none">No files match</li>{/each}
	</ul>
	<div class="heard min-h-12">
		<span class="label">A screen reader hears</span>
		{#if heard}
			<span class="text font-medium">“{heard.text}”</span>
			<span class="label">{heard.kind === 'assertive' ? 'Assertive: it interrupts.' : 'Polite: it waits for a pause.'} Said {times} {times === 1 ? 'time' : 'times'} so far.</span>
		{:else}
			<span class="label">Nothing yet.</span>
		{/if}
	</div>
	<p class="note leading-snug">Type “bud” quickly. Focus stays in the field, so nothing would tell a screen reader the list shrank. The count is said once, after you stop, not once per letter. A failed save is an error, so it interrupts.</p>
</div>

<style>
	.demo {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
	}
	.files {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1) var(--parasol-space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--parasol-type-body);
	}
	.none {
		color: var(--subtle-foreground);
	}
	.heard {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		padding: var(--parasol-space-2) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.label {
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.text {
		font-size: var(--parasol-type-body);
		color: var(--foreground-strong);
	}
	.note {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
		text-wrap: pretty;
	}
</style>
