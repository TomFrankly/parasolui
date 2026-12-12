<!--
  "On this page": the page's h2 and h3 as links in the right-hand column (Griddle's docs, and most
  docs sites), with the one being read marked as the page scrolls. Prerendered with the page, so it
  works before the scripts load. Narrower windows have no column for it: the same list opens from
  the page bar's On this page button, in a popover (compact) or a drawer (phone), and a pick
  closes it (`onpick`).
-->
<script lang="ts">
	import type { Heading } from './markdown'

	let {
		headings,
		scroller,
		head = true,
		onpick,
	}: { headings: Heading[]; scroller: HTMLElement | null; head?: boolean; onpick?: () => void } = $props()

	const shown = $derived(headings.filter((h) => h.level === 2 || h.level === 3))
	let current = $state<string | null>(null)

	// The current heading: the last one above a line a little below the header.
	$effect(() => {
		const area = scroller
		if (!area) return
		const read = () => {
			const line = area.getBoundingClientRect().top + 96
			let at: string | null = null
			for (const h of shown) {
				const el = document.getElementById(h.id)
				if (el && el.getBoundingClientRect().top <= line) at = h.id
			}
			current = at ?? shown[0]?.id ?? null
		}
		read()
		area.addEventListener('scroll', read, { passive: true })
		return () => area.removeEventListener('scroll', read)
	})
</script>

{#if shown.length > 1}
	<nav class="docs-on-page" aria-label="On this page">
		{#if head}<p class="docs-on-page-head">On this page</p>{/if}
		<ul>
			{#each shown as h (h.id)}
				<li data-level={h.level}><a href="#{h.id}" aria-current={h.id === current ? 'location' : undefined} onclick={onpick}>{h.text}</a></li>
			{/each}
		</ul>
	</nav>
{/if}
