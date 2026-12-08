<!-- Hue: the 18 names. Each one as a Tag, as a dot (the solid colour) and as text (the text colour). -->
<script lang="ts">
	import { Tag, type Hue } from '@parasolui/ui/tag'
	import { HUES, hueVars } from '@parasolui/tokens/hues'
	import Code from '../../example/Code.svelte'

	let picked = $state<Hue>('teal')
	const hues: readonly Hue[] = HUES
</script>

<div class="flex flex-col gap-3">
	<div class="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-3 gap-y-1.5">
		{#each hues as hue (hue)}
			<div class="flex items-center gap-2">
				<span class="size-2.5 flex-none rounded-full" style:background={hueVars(hue).solid}></span>
				<Tag {hue} label={hue} size="sm" />
				<span class="text-(length:--parasol-type-label) font-medium" style:color={hueVars(hue).text}>Aa</span>
			</div>
		{/each}
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Every hue: its dot, a Tag in it, and its text color. A part with a <code>hue</code> prop takes one of these names.</p>
	<Code
		code={`import { Tag, type Hue } from '@parasolui/ui/tag'
import { HUES } from '@parasolui/tokens/hues'

let hue: Hue = '${picked}'
<Tag {hue} label="Design" />`}
	/>
</div>
