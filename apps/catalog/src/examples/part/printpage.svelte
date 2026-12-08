<!-- printPage: Print prints only the page below (the box marked `data-print-page`), with this catalog's sidebar and bars left off paper, scrolled to the top, its closed section opened and the word count at the end. Cancel the print dialog and the box is scrolled back and folded again. -->
<script lang="ts">
	import { printPage } from '@parasolui/ui/print'
	import { Button } from '@parasolui/ui/button'
	import { wordsIn } from '@parasolui/editor'

	let page = $state<HTMLElement>()
	const paragraphs = Array.from({ length: 12 }, (_, i) => `Paragraph ${i + 1}. Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, I thought I would sail about a little and see the watery part of the world.`)
	const words = paragraphs.reduce((n, p) => n + wordsIn(p), 0)
	let printed = $state(0)
	async function print() {
		await printPage({ host: page, footer: { words, wpm: 150 } })
		printed++
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex items-center gap-3">
		<Button onclick={print} data-testid="print-page">Print…</Button>
		<span class="text-label text-muted-foreground" data-testid="print-count">Printed {printed}×</span>
	</div>
	<div bind:this={page} data-print-page class="h-64 overflow-auto rounded-lg border p-4" data-testid="print-box">
		<h2 class="text-title font-semibold">The Whale</h2>
		{#each paragraphs.slice(0, 6) as p (p)}<p class="mt-2">{p}</p>{/each}
		<details class="mt-2">
			<summary>More (closed on screen, open on paper)</summary>
			{#each paragraphs.slice(6) as p (p)}<p class="mt-2">{p}</p>{/each}
		</details>
		<p class="mt-2">Read more at <a class="underline" href="https://en.wikipedia.org/wiki/Moby-Dick">Wikipedia</a>.</p>
	</div>
</div>
