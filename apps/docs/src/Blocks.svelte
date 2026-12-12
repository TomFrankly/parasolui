<!--
  A docs page's blocks (markdown.ts `renderPage`) drawn with the kit: code in a CodeBlock (Copy,
  Wrap, Collapse), a table in a ContentTable (Copy as Markdown), callouts and toggles in the page
  editor's look, pictures with their action bar and the lightbox, and the catalog's examples with
  their code under them. Plain runs of text are the renderer's HTML. Server-drawn too, so a
  prerendered page shows all of it before the script runs.
-->
<script lang="ts">
	import Blocks from './Blocks.svelte'
	import { CodeBlock } from '@parasolui/ui/code-block'
	import { ContentTable } from '@parasolui/ui/content-table'
	import DocsPicture from './DocsPicture.svelte'
	import type { Block } from './markdown'

	let { blocks }: { blocks: Block[] } = $props()

	const CALLOUTS: Record<string, { label: string; icon: string }> = {
		note: { label: 'Note', icon: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>' },
		tip: { label: 'Tip', icon: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>' },
		important: { label: 'Important', icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v2"/><path d="M12 13h.01"/>' },
		warning: { label: 'Warning', icon: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>' },
		caution: { label: 'Caution', icon: '<path d="M12 16h.01"/><path d="M12 8v4"/><path d="M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z"/>' },
	}
</script>

{#each blocks as b, i (i)}
	{#if b.type === 'html'}
		{@html b.html}
	{:else if b.type === 'code'}
		<figure class="docs-code" data-parasol-src={b.src}>
			{#if b.path}<figcaption class="docs-code-path"><code>{b.path}</code></figcaption>{/if}
			<CodeBlock code={b.code} language={b.language} />
		</figure>
	{:else if b.type === 'table'}
		<div class="docs-table" data-parasol-src={b.src}>
			<ContentTable>{@html b.html}</ContentTable>
		</div>
	{:else if b.type === 'callout'}
		{@const look = CALLOUTS[b.kind]}
		<div class="docs-callout" data-callout={b.kind} data-parasol-src={b.src}>
			{#if look}
				<p class="docs-callout-head">
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{@html look.icon}</svg>
					{look.label}
				</p>
			{/if}
			<div class="docs-callout-body"><Blocks blocks={b.blocks} /></div>
		</div>
	{:else if b.type === 'toggle'}
		<details class="docs-toggle" data-parasol-src={b.src}>
			<summary>
				<svg class="docs-toggle-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
				<span>{@html b.summary}</span>
			</summary>
			<div class="docs-toggle-content"><Blocks blocks={b.blocks} /></div>
		</details>
	{:else if b.type === 'image'}
		<DocsPicture url={b.url} alt={b.alt} caption={b.caption} src={b.src} />
	{:else if b.type === 'example'}
		<figure class="docs-example" data-example={b.label} data-parasol-src={b.src}>
			<div class="docs-example-live" data-example-live></div>
			<CodeBlock code={b.code} language="svelte" label={b.file} collapsed />
		</figure>
	{/if}
{/each}
