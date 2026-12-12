<!-- One of the header's glyphs (icons.ts), sized by its box's CSS. -->
<script lang="ts">
	import { SITE_ICONS, type SiteIconName } from './icons'

	let { name }: { name: SiteIconName } = $props()
	const icon = $derived(SITE_ICONS[name])
</script>

<svg
	class="parasol-site-glyph"
	viewBox="0 0 {icon.box} {icon.box}"
	fill={icon.fill ? 'currentColor' : 'none'}
	stroke={icon.fill ? undefined : 'currentColor'}
	stroke-width={icon.fill ? undefined : 1.8}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true">{@html icon.body}</svg
>
