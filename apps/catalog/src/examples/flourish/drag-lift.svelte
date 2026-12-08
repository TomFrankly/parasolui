<!-- Lift and settle: on in the kit (drag-lift.css). The switch turns it off page-wide. Drag a card. -->
<script lang="ts">
	import { dragFrom, dropIndex, dropLine, liftGhost, LIFTED } from '@parasolui/ui/drag'
	import { Switch } from '@parasolui/ui/switch'
	import { setFlourishFlags } from '@parasolui/ui/flourish/flag.svelte'

	let on = $state(true)
	// Page-wide while this example is open, like a host's preview: off lists the piece in
	// <html data-parasol-flourish-off>, which switches its stylesheet off.
	$effect(() => {
		setFlourishFlags({ 'drag-lift': on })
		return () => setFlourishFlags({})
	})

	let cards = $state(['Plan the launch', 'Write the post', 'Record the video', 'Ship it'])
	let row = $state<HTMLElement | null>(null)

	function press(e: PointerEvent, card: string) {
		if (e.button !== 0 || !row) return
		const el = e.currentTarget as HTMLElement
		const rest = () => [...row!.querySelectorAll<HTMLElement>('[data-card]')].filter((c) => c !== el)
		let ghost: ReturnType<typeof liftGhost> | undefined
		let line: ReturnType<typeof dropLine> | undefined
		let at = -1
		dragFrom(e, {
			start: () => {
				ghost = liftGhost([el], e, { strip: ['data-card'] })
				line = dropLine(el)
				el.classList.add(LIFTED)
			},
			move: (ev) => {
				ghost?.move(ev)
				const els = rest()
				at = dropIndex(els, ev.clientX, 'x')
				const r = (els[at] ?? els[at - 1]).getBoundingClientRect()
				line?.show({ x: at < els.length ? r.left - 5 : r.right + 3, y: r.top, w: 2, h: r.height })
			},
			end: (dragged, _, cancelled) => {
				const moves = dragged && at >= 0 && !cancelled
				// The ghost springs onto the card in its new place, or back where it was.
				ghost?.drop(moves ? () => el : 'start')
				line?.remove()
				el.classList.remove(LIFTED)
				if (!moves) return
				const next = cards.filter((c) => c !== card)
				next.splice(at, 0, card)
				cards = next
			},
		})
	}
</script>

<div class="flex flex-col gap-3">
	<label class="toggle"><Switch bind:checked={on} aria-label="Lift and settle" />Lift and settle</label>
	<div bind:this={row} class="cards" data-testid="drag-lift-example">
		{#each cards as card (card)}
			<!-- svelte-ignore a11y_no_static_element_interactions (a pointer demo: the Parts example dragFrom has the keyboard way) -->
			<div class="card w-36 font-medium" data-card={card} onpointerdown={(e) => press(e, card)}>{card}</div>
		{/each}
	</div>
	<p class="caption">
		Drag a card. On, it grows a touch and tilts as you pick it up, and springs into its new place when you let go (Esc sends it back). Off, the ghost appears and goes at once. Under reduced motion it never moves. The kit loads <code>drag-lift.css</code>, so this is on for every drag; the switch turns it off for the whole page while this example is open.
	</p>
</div>

<style>
	.toggle {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-body);
	}
	.cards {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-3);
	}
	.card {
		padding: var(--parasol-space-3);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--card);
		font-size: var(--parasol-type-label);
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	.caption {
		margin: 0;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
</style>
