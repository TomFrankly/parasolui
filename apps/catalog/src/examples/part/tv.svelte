<!-- tv: one variant recipe, picked from with two switchers. The chip wears the classes it returns. -->
<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { Input } from '@parasolui/ui/input'
	import { tv } from '@parasolui/ui/utils'
	import Code from '../../example/Code.svelte'

	const chip = tv({
		base: 'inline-flex items-center rounded-md font-medium',
		variants: {
			tone: {
				plain: 'bg-muted text-foreground',
				loud: 'bg-primary text-primary-foreground',
			},
			size: {
				sm: 'h-6 px-2 text-caption',
				md: 'h-8 px-3 text-label',
			},
		},
		defaultVariants: { tone: 'plain', size: 'md' },
	})

	const TONES = [
		{ value: 'plain', label: 'Plain' },
		{ value: 'loud', label: 'Loud' },
	]
	const SIZES = [
		{ value: 'sm', label: 'Small' },
		{ value: 'md', label: 'Medium' },
	]
	let tone = $state('plain')
	let size = $state('md')
	let extra = $state('')
	const classes = $derived(chip({ tone: tone as 'plain' | 'loud', size: size as 'sm' | 'md', class: extra }))
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-3">
		<label class="flex items-center gap-2 text-label">Tone
			<Select.Root type="single" bind:value={tone}>
				<Select.Trigger size="sm" aria-label="Tone">{TONES.find((o) => o.value === tone)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each TONES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</label>
		<label class="flex items-center gap-2 text-label">Size
			<Select.Root type="single" bind:value={size}>
				<Select.Trigger size="sm" aria-label="Size">{SIZES.find((o) => o.value === size)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each SIZES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</label>
		<Input class="w-40 font-mono" bind:value={extra} aria-label="Extra classes" placeholder="class: 'px-6'" />
	</div>
	<div class="grid max-w-md grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-label">
		<span class="text-muted-foreground">Returns</span>
		<code class="rounded-md bg-background px-2 py-1.5 break-words select-text">{classes}</code>
		<span class="text-muted-foreground">Worn</span>
		<span><span class={classes}>Draft</span></span>
	</div>
	<p class="m-0 text-label text-muted-foreground">Pick a tone and a size and read the classes. Then type <code>px-6</code> in the field: it replaces the size’s own padding, because this <code>tv</code> merges with the kit’s <code>twMerge</code>.</p>
	<Code
		code={`import { tv } from '@parasolui/ui/utils'

const chip = tv({
	base: 'inline-flex items-center rounded-md font-medium',
	variants: {
		tone: { plain: 'bg-muted text-foreground', loud: 'bg-primary text-primary-foreground' },
		size: { sm: 'h-6 px-2 text-caption', md: 'h-8 px-3 text-label' },
	},
	defaultVariants: { tone: 'plain', size: 'md' },
})

chip({ tone: '${tone}', size: '${size}'${extra.trim() ? `, class: '${extra.trim()}'` : ''} })`}
	/>
</div>
