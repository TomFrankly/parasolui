<script lang="ts">
	import { shellTooltip } from '@parasolui/ui/desktop'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Toggle } from '@parasolui/ui/toggle'

	let bold = $state(true)
	let italic = $state(false)
	let pinned = $state(false)
	let starred = $state(false)
	const on = $derived(
		[bold && 'bold', italic && 'italic', pinned && 'pinned', starred && 'starred'].filter(Boolean).join(', ') || 'nothing',
	)
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<Toggle bind:pressed={bold} aria-label="Bold" {@attach shellTooltip('Bold')}><ParasolIcon name="lucide:bold" /></Toggle>
		<Toggle bind:pressed={italic} aria-label="Italic" {@attach shellTooltip('Italic')}><ParasolIcon name="lucide:italic" /></Toggle>
		<Toggle bind:pressed={pinned} variant="outline"><ParasolIcon name="lucide:pin" />Pin</Toggle>
		<Toggle bind:pressed={starred} variant="outline" size="sm"><ParasolIcon name="lucide:star" />Star</Toggle>
		<Toggle variant="outline" size="lg" disabled><ParasolIcon name="lucide:underline" />Underline</Toggle>
	</div>
	<p class="text-label text-muted-foreground">
		On: {on}. Click a toggle: it stays pressed until you click it again. The first two are the default look, the others are outline, in the sm and lg sizes too. The last is disabled.
	</p>
</div>
