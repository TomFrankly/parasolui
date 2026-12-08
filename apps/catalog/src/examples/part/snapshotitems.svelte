<!-- motion/reorder: a list that slides its items when it re-sorts or filters, and cascades in on its first draw. -->
<script module lang="ts">
	export const also = ['flourish:flip-reorder', 'flourish:stagger']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { playReorder, snapshotItems, staggerIn } from '@parasolui/ui/motion/reorder'
	import { tick } from 'svelte'

	const ALL = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']
	let shown = $state([...ALL])
	let list = $state<HTMLElement | null>(null)

	async function arrange(next: string[]) {
		if (!list) return
		const snap = snapshotItems(list)
		shown = next
		await tick()
		playReorder(list, snap)
	}
	const short = () => arrange(ALL.filter((n) => n.length <= 5))
	async function again() {
		shown = []
		await tick()
		shown = [...ALL]
		await tick()
		if (list) staggerIn(list)
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-2">
		<Button size="sm" variant="secondary" onclick={() => arrange([...shown].sort())}>Sort A to Z</Button>
		<Button size="sm" variant="ghost" onclick={() => arrange(ALL.filter((n) => shown.includes(n)))}>By distance</Button>
		<Button size="sm" variant="ghost" onclick={short}>Short names</Button>
		<Button size="sm" variant="ghost" onclick={() => arrange([...ALL])}>All</Button>
		<Button size="sm" variant="ghost" onclick={again}>Draw again</Button>
	</div>
	<div bind:this={list} class="relative flex max-w-xs flex-col gap-1">
		{#each shown as name (name)}
			<div data-row-id={name} class="rounded-md bg-background px-2 py-1 text-label">{name}</div>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">
		Sort, filter and bring them back: the rows that stay slide from their old places, the ones that go fade where they were, the ones
		that come back fade in. Draw again shows the first-render cascade, at most 150ms from the first row to the last.
	</p>
</div>
