<!--
  `::file[path#region]` in the editor: the file's code, read from the repo, under its path. The
  label is the directive's own text, so changing it is a change to the Markdown, not to the code.
-->
<script lang="ts">
	import type { DirectiveProps } from '@parasolui/editor'
	import { editing } from './editing.svelte'

	let { label }: DirectiveProps = $props()
	const file = $derived(editing.page?.files[label] ?? null)
</script>

<figure class="docs-file">
	<figcaption><code>{label}</code></figcaption>
	{#if file}
		<pre><code>{file.code}</code></pre>
	{:else}
		<p class="docs-missing">Save to read this file.</p>
	{/if}
</figure>
