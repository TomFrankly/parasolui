<!--
  watchPointerEnd: a drag that always ends. Drag the knob and let go outside the window, or
  switch apps mid-drag: the knob is released either way.
-->
<script lang="ts">
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { isReleased, watchPointerEnd } from '@parasolui/ui/pointer-end'
	import Code from '../../example/Code.svelte'

	let value = $state(40)
	let dragging = $state(false)
	let ends = $state(0)
	let track = $state<HTMLElement | null>(null)

	function place(event: PointerEvent) {
		if (!track) return
		const box = track.getBoundingClientRect()
		value = Math.round(Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) * 100)
	}
	function onpointerdown(event: PointerEvent) {
		if (event.button !== 0 || dragging) return
		event.preventDefault()
		;(event.currentTarget as HTMLElement).focus()
		dragging = true
		place(event)
		// A move with no button held means the release happened where we couldn't hear it.
		const onmove = (e: PointerEvent) => {
			if (!isReleased(e)) place(e)
		}
		window.addEventListener('pointermove', onmove)
		watchPointerEnd(window, () => {
			window.removeEventListener('pointermove', onmove)
			dragging = false
			ends++
		})
	}
	function onkeydown(event: KeyboardEvent) {
		const up = event.key === 'ArrowRight' || event.key === 'ArrowUp'
		const down = event.key === 'ArrowLeft' || event.key === 'ArrowDown'
		if (event.key === 'Home') value = 0
		else if (event.key === 'End') value = 100
		else if (up || down) value = Math.max(0, Math.min(100, value + (up ? 5 : -5)))
		else return
		event.preventDefault()
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-sm flex-col gap-2">
		<div bind:this={track} class="track relative h-6">
			<div class="knob parasol-focus absolute top-0 size-6 -translate-x-1/2" style:left="{value}%" role="slider" tabindex="0" aria-label="Level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} data-dragging={dragging || undefined} {onpointerdown} {onkeydown}></div>
		</div>
		<div class="flex items-center gap-3 text-label">
			<StatusBadge tone={dragging ? 'info' : 'neutral'} label={dragging ? 'Dragging' : 'Released'} />
			<span class="text-muted-foreground tabular-nums">Level {value}. Ended {ends} {ends === 1 ? 'time' : 'times'}.</span>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Drag the knob. Then try to lose the release: let go outside the window, or switch apps while you hold it. The badge always goes back to Released, so the knob never follows a pointer with no button down.</p>
	<Code
		code={`import { watchPointerEnd } from '@parasolui/ui/pointer-end'

function onpointerdown() {
	dragging = true
	watchPointerEnd(window, () => (dragging = false))
}`}
	/>
</div>

<style>
	.track {
		margin-inline: var(--parasol-space-3);
		border-radius: var(--parasol-radius-6);
		background: var(--background);
	}
	.knob {
		border-radius: var(--parasol-radius-6);
		background: var(--primary);
		cursor: grab;
		touch-action: none;
		&[data-dragging] {
			cursor: grabbing;
		}
	}
</style>
