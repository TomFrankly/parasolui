<!-- dragFrom: rows that drag to reorder, with the kit's ghost and drop line. A press that doesn't move stays a click. -->
<script lang="ts">
	import { dragFrom, dropIndex, dropLine, liftGhost, LIFTED } from '@parasolui/ui/drag'

	let items = $state(['Inbox', 'Today', 'Upcoming', 'Someday', 'Archive'])
	let picked = $state('Today')
	let list = $state<HTMLElement | null>(null)

	function press(e: PointerEvent, item: string) {
		if (e.button !== 0 || !list) return
		const row = e.currentTarget as HTMLElement
		const rest = () => [...list!.querySelectorAll<HTMLElement>('[data-item]')].filter((el) => el !== row)
		let ghost: ReturnType<typeof liftGhost> | undefined
		let line: ReturnType<typeof dropLine> | undefined
		let at = -1
		dragFrom(e, {
			scroller: list,
			start: () => {
				ghost = liftGhost([row], e, { axis: 'y', strip: ['data-item'] })
				line = dropLine(row)
				row.classList.add(LIFTED)
			},
			move: (ev) => {
				ghost?.move(ev)
				const els = rest()
				at = dropIndex(els, ev.clientY, 'y')
				const r = (els[at] ?? els[at - 1]).getBoundingClientRect()
				line?.show({ x: r.left, y: at < els.length ? r.top - 1 : r.bottom - 1, w: r.width, h: 2 })
			},
			end: (dragged, _, cancelled) => {
				const moves = dragged && at >= 0 && !cancelled
				// The ghost settles onto the row in its new place, or back where it was.
				ghost?.drop(moves ? () => row : 'start')
				line?.remove()
				row.classList.remove(LIFTED)
				if (!dragged) return void (picked = item)
				if (!moves) return
				const next = items.filter((i) => i !== item)
				next.splice(at, 0, item)
				items = next
			},
		})
	}

	/** The keyboard's way to reorder: Alt and an arrow moves the row. */
	function onkeydown(e: KeyboardEvent, item: string) {
		const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
		if (!step) return
		e.preventDefault()
		const i = items.indexOf(item)
		const to = i + step
		if (to < 0 || to >= items.length) return
		if (e.altKey) {
			const next = [...items]
			next.splice(to, 0, ...next.splice(i, 1))
			items = next
		}
		// The row keeps the focus when it moves; without Alt the focus walks to its neighbour.
		const focus = e.altKey ? item : items[to]
		queueMicrotask(() => list?.querySelector<HTMLElement>(`[data-item="${focus}"]`)?.focus())
	}
</script>

<div class="flex max-w-xs flex-col gap-2">
	<div bind:this={list} class="rows flex flex-col" role="list" aria-label="Lists" data-testid="drag-example">
		{#each items as item (item)}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (each row is held and moved: it takes the press, the focus and the Alt+arrow keys) -->
			<div class="row parasol-focus flex items-center text-label" role="listitem" tabindex="0" aria-current={picked === item ? 'true' : undefined} data-item={item} onpointerdown={(e) => press(e, item)} onkeydown={(e) => onkeydown(e, item)}>{item}</div>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">Drag a row to move it; click one to pick it. With the keys: the arrows walk the rows, Alt and an arrow moves one.</p>
</div>

<style>
	.rows {
		gap: var(--parasol-space-0-5);
	}
	.row {
		height: var(--parasol-space-8);
		padding: 0 var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
		cursor: grab;
		touch-action: none;
		user-select: none;
		&[aria-current='true'] {
			background: var(--accent);
		}
	}
</style>
