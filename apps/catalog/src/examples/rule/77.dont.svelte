<!--
  Rule 77 broken on purpose: the kit's SearchField with its ellipsis turned off, the way a field
  looks when nothing in the app sets text-overflow, so the placeholder is cut at the edge.
-->
<script lang="ts">
	import { SearchField } from '@parasolui/ui/desktop'

	let { placeholder, width }: { placeholder: string; width: number } = $props()
	let query = $state('')
</script>

<div class="clipped max-w-full" style:width="{width}px">
	<SearchField bind:value={query} {placeholder} />
</div>

<style>
	.clipped :global(input) {
		text-overflow: clip;
	}
</style>
