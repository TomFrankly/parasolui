<!-- PageOutline: a page's headings beside it. The first offers sections (`ondrill`): point at a heading for its drill-in button, or ⌘-click it. The second has none, so each heading only goes there. -->
<script lang="ts">
	import { PageOutline } from '@parasolui/views'

	const headings = [
		{ level: 1, text: 'Getting started' },
		{ level: 2, text: 'Install' },
		{ level: 2, text: 'First page' },
		{ level: 1, text: 'Writing' },
		{ level: 2, text: 'Headings' },
	]
	let active = $state(-1)
	let went = $state('')
</script>

<div class="grid max-w-xl grid-cols-2 gap-4">
	<section class="flex min-w-0 flex-col gap-2" aria-label="With sections">
		<p class="text-label text-muted-foreground">With sections</p>
		<PageOutline {headings} {active} onjump={(i) => (went = headings[i].text)} ondrill={(i) => (active = i)} data-testid="outline-sections" />
		<p class="text-label text-muted-foreground" data-testid="outline-shown">Showing: {active >= 0 ? headings[active].text : 'Whole page'}</p>
	</section>
	<section class="flex min-w-0 flex-col gap-2" aria-label="Without sections">
		<p class="text-label text-muted-foreground">Without sections</p>
		<PageOutline {headings} onjump={(i) => (went = headings[i].text)} data-testid="outline-plain" />
	</section>
	<p class="col-span-2 text-label text-muted-foreground" data-testid="outline-went">Went to: {went || 'nothing yet'}</p>
</div>
