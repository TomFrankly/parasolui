<script lang="ts" module>
	export const also = ['flourish:prefetch-intent']
</script>

<!--
  prefetchIntent: each row "loads" its page when the pointer rests on it (65ms), when it's pressed
  or when it's tabbed to. Sweep the pointer down the list quickly: nothing loads. Rest on one: it
  loads once, and again only after the pointer leaves and comes back.
-->
<script lang="ts">
	import { prefetchIntent } from '@parasolui/ui/hover-intent'

	const pages = ['Inbox', 'Today', 'Upcoming', 'Projects', 'Archive']
	let log = $state<string[]>([])
	const load = (page: string) => (log = [`Loaded ${page}`, ...log].slice(0, 5))
</script>

<div class="flex gap-6">
	<ul class="m-0 flex w-48 list-none flex-col gap-0.5 p-0">
		{#each pages as page (page)}
			<li>
				<a class="block rounded-md px-2 py-1 text-body text-foreground no-underline hover:bg-(--parasol-tint-hover)" href="#{page.toLowerCase()}" onclick={(e) => e.preventDefault()} {@attach prefetchIntent(() => load(page))}>{page}</a>
			</li>
		{/each}
	</ul>
	<ol class="m-0 flex list-none flex-col gap-1 p-0 text-label text-muted-foreground" aria-live="polite">
		{#each log as line, i (i)}<li>{line}</li>{:else}<li>Nothing loaded yet.</li>{/each}
	</ol>
</div>
