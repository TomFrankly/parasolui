<!--
  `::file[path#region]` in the editor: the file's code, read from the repo, under its path, drawn
  as the page draws it (Blocks.svelte): the kit's CodeBlock, highlighted, with line numbers. The
  label is the directive's own text, so changing it is a change to the Markdown, not to the code.
-->
<script lang="ts">
	import type { DirectiveProps } from '@parasolui/editor'
	import { CodeBlock } from '@parasolui/ui/code-block'
	import { editing } from './editing.svelte'

	let { label }: DirectiveProps = $props()
	const file = $derived(editing.page?.files[label] ?? null)
</script>

<figure class="docs-code">
	<figcaption class="docs-code-path"><code>{label}</code></figcaption>
	{#if file}
		<CodeBlock code={file.code} language={file.lang} />
	{:else}
		<p class="docs-missing">Save to read this file.</p>
	{/if}
</figure>
