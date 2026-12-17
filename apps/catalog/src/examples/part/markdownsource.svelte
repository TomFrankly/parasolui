<!-- MarkdownSource: a page's Markdown as plain text (source mode). CodeMirror loads the first time this shows. Raw HTML in the Markdown (the comment, the embed) is highlighted as HTML; ⌘F finds. Line numbers come from the app's own CodeMirror extension (`extensions`), and Language swaps in JavaScript (`language`), colored with the theme's code tokens; both swap in place. Below it, the text as onchange last gave it. -->
<script lang="ts">
	import { MarkdownSource, type MarkdownSourceHandle } from '@parasolui/editor/source'
	import { Button } from '@parasolui/ui/button'
	import { Switch } from '@parasolui/ui/switch'
	import { Label } from '@parasolui/ui/label'
	import * as Select from '@parasolui/ui/select'
	import type { Extension } from '@codemirror/state'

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
	let code = $state(`// A code file: the same editor, its language in place of Markdown.
export function wordCount(text: string): number {
	const words = text.trim().split(/\\s+/)
	return text.trim() === '' ? 0 : words.length
}
`)
	let wrap = $state(true)
	let numbers = $state(false)
	let lang = $state<'markdown' | 'javascript'>('markdown')
	const LANGUAGES = [
		{ value: 'markdown', label: 'Markdown' },
		{ value: 'javascript', label: 'JavaScript' },
	] as const
	// CodeMirror's pieces load with import(), as the editor does: nothing before the example shows.
	let lineNumbers = $state<Extension>()
	let javascript = $state<Extension>()
	$effect(() => {
		if (numbers && !lineNumbers) void import('@codemirror/view').then((m) => (lineNumbers = m.lineNumbers()))
	})
	$effect(() => {
		if (lang === 'javascript' && !javascript) void import('@codemirror/lang-javascript').then((m) => (javascript = m.javascript({ typescript: true })))
	})
	const extensions = $derived(numbers && lineNumbers ? [lineNumbers] : [])
	const coding = $derived(lang === 'javascript' && !!javascript)
	let mono = $state(true)
	let editor = $state<MarkdownSourceHandle>()
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-4">
		<span class="flex items-center gap-2"><Switch id="ms-wrap" bind:checked={wrap} /><Label for="ms-wrap">Wrap lines</Label></span>
		<span class="flex items-center gap-2"><Switch id="ms-mono" bind:checked={mono} /><Label for="ms-mono">Monospaced</Label></span>
		<span class="flex items-center gap-2"><Switch id="ms-numbers" bind:checked={numbers} /><Label for="ms-numbers">Line numbers</Label></span>
		<Select.Root type="single" bind:value={lang}>
			<Select.Trigger size="sm" aria-label="Language">{LANGUAGES.find((l) => l.value === lang)?.label}</Select.Trigger>
			<Select.Content align="start">
				{#each LANGUAGES as l (l.value)}<Select.Item value={l.value} label={l.label} />{/each}
			</Select.Content>
		</Select.Root>
		<Button size="sm" variant="outline" disabled={!editor} onclick={() => editor?.find()}>Find…</Button>
	</div>
	{#key wrap}
		<MarkdownSource
			value={coding ? code : text}
			label="Example page, Markdown"
			language={coding ? javascript : undefined}
			{extensions}
			{wrap}
			font={mono ? 'mono' : 'text'}
			onchange={(t) => (coding ? (code = t) : (text = t))}
			onready={(h) => (editor = h)}
			data-testid="example-markdown-source"
		/>
	{/key}
	<p class="text-caption text-muted-foreground">{(coding ? code : text).length} characters, {(coding ? code : text).split('\n').length} lines</p>
</div>
