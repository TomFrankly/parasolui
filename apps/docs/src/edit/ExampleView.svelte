<!--
  `::example[part:x]` in the editor: the catalog's example, live, as the page shows it.
-->
<script lang="ts">
	import type { DirectiveProps } from '@parasolui/editor'
	import { mountExamples } from '../examples'
	import { editing } from './editing.svelte'

	let { label }: DirectiveProps = $props()
	let place = $state<HTMLElement | null>(null)
	const known = $derived(Boolean(editing.page?.examples[label]))

	$effect(() => {
		if (!place || !editing.page) return
		return mountExamples(place, editing.page.examples)
	})
</script>

<div bind:this={place}>
	<figure class="docs-example" data-example={label}>
		{#if known}
			<div class="docs-example-live" data-example-live></div>
		{:else}
			<p class="docs-missing">Save to load this example.</p>
		{/if}
	</figure>
</div>
