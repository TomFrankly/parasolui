<!-- importMarkdown: a Markdown file with front matter, read into fields, a title and a body. Edit the file, or split it at its headings: each part becomes a document of its own, titled by its heading. -->
<script lang="ts">
	import { importMarkdown } from '@parasolui/editor/import'
	import { Textarea } from '@parasolui/ui/textarea'
	import { SegmentedControl } from '@parasolui/ui/desktop'

	let text = $state(`---
title: How to Study
tags: [learning, focus]
author:
  name: Tom
draft: false
---
A short guide.

# Plan
Decide what to study first.

## Each day
Thirty minutes, no phone.

# Review
Test yourself at the end of the week.`)
	let split = $state<'none' | '1' | '2'>('none')
	const docs = $derived(importMarkdown(text, { split: split === 'none' ? null : (Number(split) as 1 | 2) }))
</script>

<div class="grid gap-3 md:grid-cols-2">
	<Textarea bind:value={text} rows={18} class="font-mono text-label" aria-label="Markdown file" data-testid="import-text" />
	<div class="flex flex-col gap-3">
		<SegmentedControl
			label="Split"
			bind:value={split}
			options={[
				{ value: 'none', label: 'None' },
				{ value: '1', label: 'Heading 1' },
				{ value: '2', label: 'Heading 2' },
			]}
		/>
		<ol class="flex flex-col gap-2" data-testid="import-docs">
			{#each docs as d, i (i)}
				<li class="rounded-lg border p-3">
					<div class="font-semibold">{d.title ?? 'Untitled'}</div>
					<pre class="mt-1 text-label whitespace-pre-wrap text-muted-foreground">{JSON.stringify(d.fields)}</pre>
					<pre class="mt-1 text-label whitespace-pre-wrap">{d.body}</pre>
				</li>
			{/each}
		</ol>
	</div>
</div>
