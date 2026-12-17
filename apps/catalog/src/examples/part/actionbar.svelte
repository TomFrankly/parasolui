<!-- ActionBar: select words in the paragraph and a SelectionBar shows over them, with actions bound to that text. Point at a picture (or Tab to it) and its bar of registered actions shows in the corner. ← → move between the buttons; Download is off on the one picture that has no file; the harbor's ⋯ menu lists every action, then Alt text (`menuAll`). The small thumbnail is under the bar's full width (twice the bar), so its actions fold into one ⋯ menu. -->
<script lang="ts">
	import { ActionBar, SelectionBar, type BarAction } from '@parasolui/ui/action-bar'
	import { ActionRegistry } from '@parasolui/ui/actions'
	import type { Hue } from '@parasolui/tokens/hues'

	type Pic = { id: string; name: string; hue: Hue; file: boolean }
	const PICS: Pic[] = [
		{ id: 'dunes', name: 'Dunes', hue: 'amber', file: true },
		{ id: 'harbour', name: 'Harbor', hue: 'blue', file: true },
		{ id: 'fern', name: 'Fern', hue: 'green', file: false },
	]
	let last = $state('nothing yet')
	let passage = $state<HTMLElement>()

	// The app's registry: each action takes the picture it is run on, so the bar gets them bound to one.
	const registry = new ActionRegistry().register(
		{ id: 'image.expand', label: 'Expand', icon: 'lucide:maximize-2', keys: ['Space'], run: () => {} },
		{ id: 'image.download', label: 'Download', icon: 'lucide:download', keys: ['Mod+Shift+S'], run: () => {} },
		{ id: 'image.copy', label: 'Copy image', icon: 'lucide:copy', keys: ['Mod+C'], run: () => {} },
	)
	const forPic = (p: Pic): BarAction[] =>
		['image.expand', 'image.download', 'image.copy'].map((id) => {
			const a = registry.get(id)!
			return { ...a, enabled: id === 'image.download' ? () => p.file : undefined, run: () => (last = `${a.label}: ${p.name}`) }
		})
	const altText = (p: Pic): BarAction => ({ id: 'image.alt', label: 'Alt text', icon: 'lucide:text-quote', run: () => (last = `Alt text: ${p.name}`) })
</script>

<div class="flex flex-col gap-3">
	<p bind:this={passage} class="m-0 max-w-md text-body">Select a few words in this paragraph: a bar shows over them with Quote and Copy, each acting on the text you picked.</p>
	<SelectionBar
		within={passage}
		label="Selected text"
		actions={(s) => [
			{ id: 'text.quote', label: 'Quote', icon: 'lucide:text-quote', run: () => (last = `Quote: ${s.text}`) },
			{ id: 'text.copy', label: 'Copy', icon: 'lucide:copy', run: () => (last = `Copy: ${s.text}`) },
		]} />
	<div class="flex flex-wrap gap-3">
		{#each PICS as p (p.id)}
			<!-- Tab into the bar and it shows for the keyboard too (focus-within). -->
			<figure class="relative m-0 h-28 {p.id === 'harbour' ? 'w-56' : 'w-40'} overflow-hidden rounded-lg" aria-label={p.name} style:background="linear-gradient(135deg, var(--parasol-hue-{p.hue}-tint), var(--parasol-hue-{p.hue}))">
				<figcaption class="absolute bottom-1.5 left-2 text-caption text-foreground">{p.name}</figcaption>
				<!-- The harbor's ⋯ menu lists every action (`menuAll`), then Alt text, as Notion's picture menu does. -->
				<ActionBar label="{p.name} image" actions={forPic(p)} more={p.id === 'harbour' ? [altText(p)] : []} menuAll={p.id === 'harbour'} data-testid="action-bar-{p.id}" />
			</figure>
		{/each}
		<figure class="relative m-0 h-28 w-24 overflow-hidden rounded-lg" aria-label="Thumbnail" style:background="linear-gradient(135deg, var(--parasol-hue-violet-tint), var(--parasol-hue-violet))">
			<figcaption class="absolute bottom-1.5 left-2 text-caption text-foreground">Small</figcaption>
			<ActionBar label="Small image" actions={forPic(PICS[0])} data-testid="action-bar-small" />
		</figure>
		<figure class="relative m-0 h-28 w-40 overflow-hidden rounded-lg bg-muted" aria-label="Lightbox image">
			<ActionBar label="Lightbox" place="bottom" registry={registry} actions={['image.download', 'image.copy']} data-testid="action-bar-bottom" />
		</figure>
	</div>
	<p class="m-0 text-label text-muted-foreground" aria-live="polite">Last: {last}</p>
</div>
