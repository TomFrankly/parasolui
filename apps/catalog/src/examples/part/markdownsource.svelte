<!-- MarkdownSource: a page's Markdown as plain text (source mode). CodeMirror loads the first time this shows. Raw HTML in the Markdown (the comment, the embed) is highlighted as HTML; ⌘F finds. Below it, the text as onchange last gave it. -->
<script lang="ts">
	import { MarkdownSource, type MarkdownSourceHandle } from '@parasolui/editor/source'
	import { Button } from '@parasolui/ui/button'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'

	let text = $state(`# Call me Ishmael

Some years ago, *never mind how long precisely*, I thought I would sail about a little and see the **watery part** of the world. Stores came from [the chandler](https://example.com/chandler){rel="nofollow sponsored"}.

<!--more-->

## The voyage

- A carpet-bag
- A few shirts
- [ ] The hope of a whale

| Ship | Captain |
| ---- | ------- |
| Pequod | Ahab |

<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" width="560" height="315" allowfullscreen></iframe>

::youtube[dQw4w9WgXcQ]{start=42}

> It is not down on any map; true places never are.
`)
	let wrap = $state(true)
	let mono = $state(true)
	let editor = $state<MarkdownSourceHandle>()
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4">
		<span class="flex items-center gap-2"><Switch id="ms-wrap" bind:checked={wrap} /><Label for="ms-wrap">Wrap lines</Label></span>
		<span class="flex items-center gap-2"><Switch id="ms-mono" bind:checked={mono} /><Label for="ms-mono">Monospaced</Label></span>
		<Button size="sm" variant="outline" disabled={!editor} onclick={() => editor?.find()}>Find…</Button>
	</div>
	{#key wrap}
		<MarkdownSource value={text} label="Example page, Markdown" {wrap} font={mono ? 'mono' : 'text'} onchange={(t) => (text = t)} onready={(h) => (editor = h)} data-testid="example-markdown-source" />
	{/key}
	<p class="text-caption text-muted-foreground">{text.length} characters, {text.split('\n').length} lines</p>
</div>
