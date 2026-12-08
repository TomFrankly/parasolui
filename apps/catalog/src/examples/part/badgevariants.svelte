<!-- badgeVariants: Badge's classes on an element of your own, here a link. Pick a variant. -->
<script lang="ts">
	import * as Select from '@parasolui/ui/select'
	import { badgeVariants, type BadgeVariant } from '@parasolui/ui/badge'
	import Code from '../../example/Code.svelte'

	const VARIANTS = ['default', 'secondary', 'outline', 'destructive', 'ghost', 'link'] as const satisfies readonly BadgeVariant[]
	const OPTIONS = VARIANTS.map((v) => ({ value: v, label: v }))
	let variant = $state<string>('secondary')
	const classes = $derived(badgeVariants({ variant: variant as BadgeVariant }))
</script>

<div class="flex flex-col gap-3">
	<label class="flex items-center gap-2 text-label">Variant
		<Select.Root type="single" bind:value={variant}>
			<Select.Trigger size="sm" aria-label="Variant">{OPTIONS.find((o) => o.value === variant)?.label}</Select.Trigger>
			<Select.Content align="end">
				{#each OPTIONS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
			</Select.Content>
		</Select.Root>
	</label>
	<div class="flex items-center gap-2 text-(length:--parasol-type-body)">
		Release notes
		<a class={classes} href="#/part/part:badgevariants">v2.4</a>
	</div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">The “v2.4” link is a plain anchor wearing Badge’s classes. Pick a variant, then hover the link.</p>
	<Code
		code={`import { badgeVariants } from '@parasolui/ui/badge'

<a class={badgeVariants({ variant: '${variant}' })} href="/releases">v2.4</a>`}
	/>
</div>
