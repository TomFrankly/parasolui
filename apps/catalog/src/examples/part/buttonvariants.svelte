<!-- buttonVariants: the classes behind Button, for an element that isn't one (here, a link). -->
<script lang="ts">
	import { Button, buttonVariants, type ButtonSize, type ButtonVariant } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import Code from '../../example/Code.svelte'

	type Variant = NonNullable<ButtonVariant>
	type Size = NonNullable<ButtonSize>
	const VARIANTS: Variant[] = ['default', 'secondary', 'outline', 'ghost', 'destructive', 'link']
	const SIZES: Size[] = ['xs', 'sm', 'default', 'lg', 'icon-xs', 'icon-sm', 'icon-bar', 'icon', 'icon-lg']
	const iconOnly = (size: Size) => size.startsWith('icon')

	let variant = $state<Variant>('outline')
	let size = $state<Size>('sm')
	const pick = (v: Variant, s: Size) => {
		variant = v
		size = s
	}
	const call = $derived(`<a href="#/part/part:button" class={buttonVariants({ variant: '${variant}', size: '${size}' })}>`)
</script>

<div class="flex flex-col gap-3">
	<div class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
		{#each VARIANTS as v (v)}
			<span class="text-label text-muted-foreground">{v}</span>
			<div class="flex min-w-0 flex-wrap items-center gap-1.5">
				{#each SIZES as s (s)}
					{#if iconOnly(s)}
						<Button variant={v} size={s} aria-label="{v}, {s}" onclick={() => pick(v, s)}><ParasolIcon name="lucide:star" /></Button>
					{:else}
						<Button variant={v} size={s} onclick={() => pick(v, s)}>{s}</Button>
					{/if}
				{/each}
			</div>
		{/each}
	</div>

	<div class="flex flex-wrap items-center gap-3">
		<a href="#/part/part:button" class={buttonVariants({ variant, size })} aria-label={iconOnly(size) ? 'Open Button’s page' : undefined}>
			{#if iconOnly(size)}
				<ParasolIcon name="lucide:arrow-up-right" />
			{:else}
				Open Button’s page<ParasolIcon name="lucide:arrow-up-right" />
			{/if}
		</a>
		<span class="text-label text-muted-foreground">A link, drawn as {variant} / {size}.</span>
	</div>
	<Code code={call} />
	<p class="text-label text-muted-foreground">Each row is a variant and each button a size. Click one: the link below takes its classes from buttonVariants.</p>
</div>
