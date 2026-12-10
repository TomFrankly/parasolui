<!-- font.css: the kit's font on its own, for a page whose own text comes before the kit's stylesheet. -->
<script lang="ts">
	import Code from '../../example/Code.svelte'
</script>

<div class="flex flex-col gap-3">
	<p class="m-0 font-sans text-(length:--parasol-type-title) font-semibold text-(--foreground-strong)">Plan the quarter in one place</p>
	<p class="m-0 font-sans text-(length:--parasol-type-body) italic">Geist, upright and italic, from one variable file each.</p>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">A landing page imports it first, so its headline paints in the kit's font before the rest of the kit loads. parasol.css loads the same files, so each downloads once.</p>
	<Code
		code={`/* src/page.css */
@import '@parasolui/ui/styles/font.css';
@import 'tailwindcss';
@import '@parasolui/ui/styles/parasol.css';`}
	/>
</div>
