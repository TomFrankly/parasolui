<!-- Skeleton: bars in the layout of the rows they stand for. Reload swaps the rows for their skeleton. -->
<script module lang="ts">
	export const also = ['flourish:skeleton']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { Skeleton } from '@parasolui/ui/desktop'

	const PEOPLE = [
		{ name: 'Ada Lovelace', note: 'Sent the notes on the engine. Wants a reply by Friday.' },
		{ name: 'Grace Hopper', note: 'Found a moth in the relay. Logged it in the book.' },
	]
	let loading = $state(true)
	function reload() {
		loading = true
		setTimeout(() => (loading = false), 1800)
	}
	$effect(() => {
		const t = setTimeout(() => (loading = false), 1800)
		return () => clearTimeout(t)
	})
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-sm flex-col gap-3 rounded-lg border border-border bg-card p-3" aria-busy={loading}>
		{#each PEOPLE as p (p.name)}
			<div class="grid grid-cols-[auto_1fr] items-start gap-3">
				{#if loading}
					<Skeleton width="2rem" height="2rem" radius="9999px" />
					<div class="flex min-h-13 flex-col justify-center gap-2">
						<Skeleton width="40%" />
						<Skeleton lines={2} />
					</div>
				{:else}
					<span class="flex size-8 items-center justify-center rounded-full bg-muted text-(length:--parasol-type-label) font-medium">{p.name[0]}</span>
					<div class="flex min-h-13 flex-col justify-center gap-0.5">
						<span class="text-(length:--parasol-type-body) font-medium">{p.name}</span>
						<span class="text-(length:--parasol-type-label) text-muted-foreground">{p.note}</span>
					</div>
				{/if}
			</div>
		{/each}
	</div>
	<div><Button size="sm" variant="outline" onclick={reload} disabled={loading}>Reload</Button></div>
	<p class="m-0 text-(length:--parasol-type-label) text-muted-foreground">Press Reload. The bars sit where the image, the name and the two lines of text will be, so nothing jumps when they arrive.</p>
</div>
