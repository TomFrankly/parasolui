<!--
  Rule 108: a growing field shows its scrollbar only once it's full. Don't: the field scrolls from
  the first line. Do: ChatComposer grows to five lines with no scrollbar, then scrolls.
-->
<script lang="ts">
	import { ChatComposer } from '@parasolui/ui/chat'
	import Compare from '../../example/Compare.svelte'

	const TEXT = 'Two lines of text\nfit without scrolling.'
	let value = $state(TEXT)
</script>

<Compare dontNote="The field shows a scrollbar on two lines, though it has room to grow." okNote="Type more lines: it grows to five with no scrollbar, then scrolls.">
	{#snippet dont()}
		<!-- The rule's own "don't": a field that always scrolls. -->
		<textarea class="loose parasol-field-text" aria-label="Message (don't)" rows="2" value={TEXT}></textarea>
	{/snippet}
	{#snippet ok()}
		<div class="w-full"><ChatComposer bind:value onsubmit={() => {}} label="Message (do)" /></div>
	{/snippet}
</Compare>

<style>
	.loose {
		width: 100%;
		resize: none;
		overflow-y: scroll;
		overscroll-behavior-y: none;
		padding: var(--parasol-space-2);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		color: var(--foreground);
		font: inherit;
	}
</style>
