<!--
  The small part of Markdown the design rules are written in: paragraphs, bullet lists (nested),
  **bold**, *emphasis*, `code`, [links](…), `###` headings and fenced code. The text is the repo's own docs; it is escaped
  before any markup is added. `inline` renders one run of text with only the inline marks, no
  blocks, for a sentence inside another element (an entry's summary in its Prose).
-->
<script lang="ts">
	let { text, inline: oneLine = false }: { text: string; inline?: boolean } = $props()

	const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
	const inline = (s: string) =>
		esc(s)
			.replace(/`([^`]+)`/g, '<code>$1</code>')
			.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
			.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
			.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<span class="ref">$1</span>')

	type Block = { type: 'p' | 'h' | 'pre'; text: string } | { type: 'ul'; items: { depth: number; text: string }[] }

	const blocks = $derived.by(() => {
		const out: Block[] = []
		// Fenced code first, so a blank line inside it doesn't end the block.
		const parts = text.split(/^```[\w-]*\n([\s\S]*?)^```[ \t]*$/m)
		parts.forEach((part, i) => {
			if (i % 2) return void out.push({ type: 'pre', text: part.replace(/\n$/, '') })
			for (const chunk of part.split(/\n\s*\n/)) {
				let para: string[] = []
				let list: { depth: number; text: string }[] = []
				const flush = () => {
					if (para.length) out.push({ type: 'p', text: para.join(' ') })
					if (list.length) out.push({ type: 'ul', items: list })
					para = []
					list = []
				}
				for (const line of chunk.split('\n')) {
					const item = /^(\s*)[-*] (.*)$/.exec(line)
					const heading = /^#{2,4} (.+)$/.exec(line)
					if (heading) {
						flush()
						out.push({ type: 'h', text: heading[1] })
					} else if (item) {
						if (para.length) flush()
						list.push({ depth: Math.floor(item[1].replace(/\t/g, '  ').length / 2), text: item[2] })
					} else if (list.length && /^\s+\S/.test(line)) list[list.length - 1].text += ` ${line.trim()}`
					else if (line.trim()) {
						if (list.length) flush()
						para.push(line.trim())
					}
				}
				flush()
			}
		})
		return out
	})
</script>

{#if oneLine}
	<span class="md-inline">{@html inline(text)}</span>
{:else}
<div class="md">
	{#each blocks as block, i (i)}
		{#if block.type === 'p'}
			<!-- eslint-disable-next-line svelte/no-at-html-tags -->
			<p>{@html inline(block.text)}</p>
		{:else if block.type === 'h'}
			<h4 class="font-semibold">{block.text}</h4>
		{:else if block.type === 'pre'}
			<pre class="leading-normal"><code>{block.text}</code></pre>
		{:else if block.type === 'ul'}
			<ul>
				{#each block.items as item, j (j)}
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					<li style:margin-inline-start="{item.depth * 1.125}rem">{@html inline(item.text)}</li>
				{/each}
			</ul>
		{/if}
	{/each}
</div>
{/if}

<style>
	.md {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2-5);
		max-width: 38rem;
		font-size: var(--parasol-type-body);
		line-height: 1.55;
		color: var(--foreground);
		user-select: text;
	}
	.md p,
	.md ul {
		margin: 0;
		text-wrap: pretty;
	}
	.md ul {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		padding-inline-start: 1.125rem;
	}
	.md h4 {
		margin: var(--parasol-space-2) 0 0;
		font-size: var(--parasol-type-body);
		color: var(--foreground-strong);
	}
	.md pre {
		margin: 0;
		padding: var(--parasol-space-2-5) var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-tint-hover);
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		overflow-x: auto;
		overscroll-behavior-x: none;
		tab-size: 2;
	}
	.md pre :global(code) {
		padding: 0;
		background: none;
		font-size: inherit;
	}
	.md :global(code),
	.md-inline :global(code) {
		padding: 0.0625rem 0.25rem;
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-tint-hover);
		/* A touch smaller than its line, never below the text floor (rule 92). */
		font-size: max(0.92em, var(--parasol-type-min));
	}
	.md :global(strong) {
		font-weight: 600;
		color: var(--foreground-strong);
	}
	.md :global(.ref) {
		color: var(--foreground-strong);
	}
</style>
