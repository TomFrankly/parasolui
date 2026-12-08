<!-- Rule 77: the same narrow search field twice. One cuts its placeholder off mid-word; the kit's SearchField ends it in "…". Drag the slider to change the width. -->
<script lang="ts">
	import { SearchField } from '@parasolui/ui/desktop'
	import { Slider } from '@parasolui/ui/slider'
	import Compare from '../../example/Compare.svelte'
	import Clipped from './77.dont.svelte'

	const PLACEHOLDER = "Search Fast fall's sections and settings"
	let width = $state(200)
	let query = $state('')
</script>

<label class="width">
	<span>Field width</span>
	<Slider type="single" bind:value={width} min={120} max={320} step={1} aria-label="Field width" />
	<span class="tabular-nums">{width}px</span>
</label>

<Compare dontNote="The placeholder stops at the field's edge, wherever that falls: halfway through a word, or a letter." okNote="The placeholder ends in “…” at the edge, on a whole letter. Widen the field and the whole text shows.">
	{#snippet dont()}<Clipped placeholder={PLACEHOLDER} {width} />{/snippet}
	{#snippet ok()}
		<div style:width="{width}px" class="max-w-full">
			<SearchField bind:value={query} placeholder={PLACEHOLDER} />
		</div>
	{/snippet}
</Compare>

<style>
	.width {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--parasol-space-3);
		margin-bottom: var(--parasol-space-3);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
