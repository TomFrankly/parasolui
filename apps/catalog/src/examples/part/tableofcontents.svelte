<!-- TableOfContents: a page's headings on its side. Point at the rail (or Tab into it) to open it; a click jumps in the page beside it. -->
<script module lang="ts">
	export const also = ['part:pagetableofcontents', 'part:pageheadings']
</script>

<script lang="ts">
	import { PageTableOfContents } from '@parasolui/ui/table-of-contents'
	import { SegmentedControl } from '@parasolui/ui/desktop'

	let side = $state<'left' | 'right'>('left')
	let scroller = $state<HTMLElement>()
	let root = $state<HTMLElement>()
	const sections = [
		{ h: 'Goal', sub: [] },
		{ h: 'Where it stands', sub: ['Built', 'Waiting on a pick'] },
		{ h: 'Decisions', sub: ['Menu check', 'Tooltip color', 'Board card inset'] },
		{ h: 'Paper cuts', sub: ['Data views', 'Page editor'] },
		{ h: 'Done', sub: [] },
	]
</script>

<div class="flex flex-col gap-3">
	<div><SegmentedControl label="Side" bind:value={side} options={[{ value: 'left' as const, label: 'Left' }, { value: 'right' as const, label: 'Right' }]} /></div>
	<div class="toc-demo">
		<div class="toc-scroll" bind:this={scroller}>
			<article class="toc-page" bind:this={root}>
				{#each sections as s (s.h)}
					<h2 class="font-semibold">{s.h}</h2>
					<p>A paragraph about {s.h.toLowerCase()}, long enough to give the page some height to scroll through.</p>
					{#each s.sub as sub (sub)}
						<h3 class="font-semibold">{sub}</h3>
						<p>More about {sub.toLowerCase()}. The rail marks this heading while it's the one being read.</p>
					{/each}
				{/each}
			</article>
		</div>
		<PageTableOfContents {root} {scroller} {side} room={0} />
	</div>
</div>

<style>
	.toc-demo {
		position: relative;
		height: calc(var(--parasol-space-12) * 7);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
	}
	.toc-scroll {
		height: 100%;
		overflow: auto;
		overscroll-behavior: none;
	}
	.toc-page {
		max-width: calc(var(--parasol-space-12) * 9);
		margin: 0 auto;
		padding: var(--parasol-space-4) var(--parasol-space-12) calc(var(--parasol-space-12) * 4);
	}
	.toc-page h2 {
		margin: var(--parasol-space-5) 0 var(--parasol-space-2);
		font-size: var(--parasol-type-heading);
	}
	.toc-page h3 {
		margin: var(--parasol-space-4) 0 var(--parasol-space-1);
	}
	.toc-page p {
		color: var(--muted-foreground);
	}
</style>
