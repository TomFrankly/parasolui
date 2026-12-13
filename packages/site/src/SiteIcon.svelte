<!--
  One of the header's glyphs (icons.ts), sized by its box's CSS. Its own 18px size holds until that CSS
  arrives, so a glyph in prerendered HTML never draws at the width of its row.
-->
<script lang="ts">
	import { SITE_ICONS, type SiteIconName } from './icons'

	let { name }: { name: SiteIconName } = $props()
	const icon = $derived(SITE_ICONS[name])
</script>

<svg
	class="parasol-site-glyph"
	width="18"
	height="18"
	viewBox="0 0 {icon.box} {icon.box}"
	fill={icon.fill ? 'currentColor' : 'none'}
	stroke={icon.fill ? undefined : 'currentColor'}
	stroke-width={icon.fill ? undefined : 1.8}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true">{@html icon.body}</svg
>
