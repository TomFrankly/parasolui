<!--
  Breadcrumbs over a page. Click a place above to go there; click the last one (or Tab to it and
  press Enter or F2) to rename it, Enter to keep the name, Escape to put it back. Drag the width
  down: the places above shrink first and show their whole title in a tooltip once cut; the last
  keeps its width until it's longer than the row.
-->
<script lang="ts">
	import { Breadcrumbs, type Crumb } from '@parasolui/ui/desktop'
	import { Slider } from '@parasolui/ui/slider'

	let name = $state('Interview transcripts from the onboarding study')
	let went = $state('')
	let width = $state(100)
	const items = $derived<Crumb[]>([
		{ id: 'home', label: 'Research', icon: 'lucide:house' },
		{ id: 'study', label: 'Onboarding study, spring round', icon: 'lucide:folder' },
		{ id: 'round', label: 'Round two interviews', icon: 'lucide:folder' },
		{ id: 'page', label: name, icon: 'lucide:file-text' },
	])
</script>

<div class="flex flex-col gap-4">
	<label class="text-label text-muted-foreground flex max-w-xs items-center gap-3">
		<span class="shrink-0">Width</span>
		<Slider type="single" bind:value={width} min={30} max={100} step={1} aria-label="Width" data-testid="breadcrumbs-width" />
	</label>
	<div class="border-border overflow-hidden rounded-lg border px-2 py-1.5" style:width="{width}%" data-testid="breadcrumbs-demo">
		<Breadcrumbs {items} onnavigate={(id) => (went = `Went to ${items.find((c) => c.id === id)?.label}`)} onrename={(next) => void (name = next)} />
	</div>
	<p class="text-label text-muted-foreground" aria-live="polite" data-testid="breadcrumbs-said">{went || 'Click a place above, or rename the page.'}</p>
</div>
