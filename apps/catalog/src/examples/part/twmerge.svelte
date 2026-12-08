<!-- twMerge: a class string in, the merged string out. The presets show the type-scale steps it knows. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Input } from '@parasolui/ui/input'
	import { twMerge } from '@parasolui/ui/merge'

	const PRESETS = [
		{ label: 'Size and color', classes: 'text-label text-foreground' },
		{ label: 'Two sizes', classes: 'text-label text-body' },
		{ label: 'Two paddings', classes: 'px-2 py-1 px-4' },
		{ label: 'Side beats axis', classes: 'px-2 pl-4' },
		{ label: 'Axis clears side', classes: 'pl-4 px-2' },
	]
	let classes = $state(PRESETS[0]!.classes)
	const merged = $derived(twMerge(classes))
	const dropped = $derived(classes.split(/\s+/).filter((name) => name && !merged.split(' ').includes(name)))
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-1.5">
		{#each PRESETS as preset (preset.label)}
			<Button size="xs" variant={classes === preset.classes ? 'secondary' : 'ghost'} onclick={() => (classes = preset.classes)}>{preset.label}</Button>
		{/each}
	</div>
	<div class="grid max-w-md grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-label">
		<span class="text-muted-foreground">In</span>
		<Input bind:value={classes} class="font-mono" aria-label="Classes" />
		<span class="text-muted-foreground">Out</span>
		<code class="rounded-md bg-background px-2 py-1.5 break-words select-text">{merged || ' '}</code>
		<span class="text-muted-foreground">Dropped</span>
		<code>{dropped.join(' ') || 'nothing'}</code>
	</div>
	<p class="m-0 text-label text-muted-foreground">Pick a preset or type classes. <code>text-label</code> is a size and <code>text-foreground</code> a color, so both stay; plain tailwind-merge doesn’t know the kit’s five size steps and reads <code>text-label</code> as a color. Two size steps are a real clash: the later one wins.</p>
</div>
