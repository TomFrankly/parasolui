<!-- flip: reorder a row of chips in one layout change, then slide each from where it was. -->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { flip, tokenMs } from '@parasolui/ui/motion/flip'
	import { tick } from 'svelte'
	import Code from '../../example/Code.svelte'

	const NAMES = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune']
	let order = $state([...NAMES])
	let row = $state<HTMLElement | null>(null)

	function arrange(next: string[]) {
		if (!row) return
		const chips = row.querySelectorAll<HTMLElement>('[data-chip]')
		void flip(
			chips,
			async () => {
				order = next
				await tick()
			},
			{ duration: tokenMs(row, '--parasol-duration-slow') },
		)
	}
	const shuffled = () => {
		const next = [...order]
		for (let i = next.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1))
			;[next[i], next[j]] = [next[j]!, next[i]!]
		}
		return next
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap gap-2">
		<Button size="sm" variant="secondary" onclick={() => arrange(shuffled())}>Shuffle</Button>
		<Button size="sm" variant="ghost" onclick={() => arrange([...order].sort())}>Sort A to Z</Button>
		<Button size="sm" variant="ghost" onclick={() => arrange([...NAMES])}>By distance</Button>
	</div>
	<div bind:this={row} class="flex max-w-sm flex-wrap gap-1.5">
		{#each order as name (name)}
			<span data-chip class="rounded-md bg-background px-2 py-1 text-label">{name}</span>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">Press Shuffle. The order changes in one step, then each chip slides from its old place with a transform. <code>playFlip</code>, <code>playResize</code> and <code>revealFromTop</code> are the pieces <code>reveal</code> and <code>disclose</code> are built from.</p>
	<Code
		code={`import { flip } from '@parasolui/ui/motion/flip'
import { tick } from 'svelte'

flip(chips, async () => {
	order = next
	await tick()
}, { duration: 200 })`}
	/>
</div>
