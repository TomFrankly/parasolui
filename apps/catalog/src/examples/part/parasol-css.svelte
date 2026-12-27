<!-- parasol.css: the one stylesheet import. What it brings, each shown by a part that needs it. -->
<script module lang="ts">
	export const also = ['part:parasol-all-themes-css', 'part:parasol-nested-looks-css']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { Tag } from '@parasolui/ui/tag'
	import Code from '../../example/Code.svelte'
</script>

<div class="flex flex-col gap-3">
	<div class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2">
		<span class="text-(length:--parasol-type-label) text-muted-foreground">Tokens, Geist</span>
		<span class="text-(length:--parasol-type-title) font-semibold text-(--foreground-strong)">Quarterly plan</span>
		<span class="text-(length:--parasol-type-label) text-muted-foreground">Hues</span>
		<div class="flex gap-1.5"><Tag hue="orange" label="Urgent" /><Tag hue="blue" label="Work" /></div>
		<span class="text-(length:--parasol-type-label) text-muted-foreground">kit.css</span>
		<div class="flex items-center gap-2"><Button size="sm">Save</Button><StatusBadge tone="ok" label="Synced" /></div>
		<span class="text-(length:--parasol-type-label) text-muted-foreground">app.css</span>
		<span class="text-(length:--parasol-type-body)">Press Tab: the ring on Save comes from here.</span>
		<span class="text-(length:--parasol-type-label) text-muted-foreground">scrollbars.css</span>
		<!-- A scrolling box takes focus so the keyboard can scroll it (axe scrollable-region-focusable). -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div tabindex="0" role="region" aria-label="A short box to scroll" class="h-10 max-w-60 overflow-y-auto text-(length:--parasol-type-label) text-muted-foreground">A thin thumb and no track. Scroll this short box to see it. It has a few lines of text so that there is something to scroll past.</div>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">An app’s stylesheet starts with these two lines. Everything above is styled by them. Light and Dark come with it; every other theme loads when it is chosen. This catalog shows themes side by side and puts a look on part of a page, so it imports parasol-all-themes-nested-looks.css instead.</p>
	<Code
		code={`/* src/app.css */
@import 'tailwindcss';
@import '@parasolui/ui/styles/parasol.css';`}
	/>
</div>
