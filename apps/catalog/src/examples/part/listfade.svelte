<!--
  listFade and revealRow on a plain list: the clipped ends fade, and the arrow keys keep the
  picked row the fade's height plus a row from the edge. The second list has the fade off and a
  gap, as a view's wide surfaces do: the scroller sits inset in its frame, and a picked row keeps
  the gap plus a row clear.
-->
<script lang="ts">
	import { listFade, revealRow, type ListFadeOptions } from '@parasolui/ui/list'
	import { pointerIntent } from '@parasolui/ui/pointer'
	import { tick } from 'svelte'
	import type { Attachment } from 'svelte/attachments'

	const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
	const LISTS: { label: string; title: string; options: ListFadeOptions }[] = [
		{ label: 'Months', title: 'Fade (a narrow list)', options: {} },
		{ label: 'Unfaded list', title: 'No fade, with a gap (a wide surface)', options: { fade: false, gap: 'var(--parasol-space-1-5)' } },
	]
	let active = $state(LISTS.map(() => 0))
	let fades = $state(LISTS.map(() => ({ top: false, bottom: false })))

	/** Reads the data-fade-top / data-fade-bottom attributes listFade keeps on the scroller. */
	const watchFades =
		(n: number): Attachment<HTMLElement> =>
		(node) => {
			const read = () => (fades[n] = { top: node.hasAttribute('data-fade-top'), bottom: node.hasAttribute('data-fade-bottom') })
			const observer = new MutationObserver(read)
			observer.observe(node, { attributes: true, attributeFilter: ['data-fade-top', 'data-fade-bottom'] })
			read()
			return () => observer.disconnect()
		}

	async function onkeydown(event: KeyboardEvent, n: number) {
		const to = { ArrowDown: active[n] + 1, ArrowUp: active[n] - 1, Home: 0, End: MONTHS.length - 1 }[event.key]
		if (to === undefined) return
		event.preventDefault()
		active[n] = Math.max(0, Math.min(MONTHS.length - 1, to))
		await tick()
		const list = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
		revealRow(list, list?.querySelector('[aria-selected="true"]'))
	}
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-xl items-start gap-4 sm:grid-cols-2">
		{#each LISTS as l, n (l.label)}
			<div class="flex flex-col gap-2">
				<span class="text-label text-muted-foreground">{l.title}</span>
				<div class="frame h-40">
					<div
						class="list parasol-focus-inset"
						role="listbox"
						tabindex="0"
						aria-label={l.label}
						aria-activedescendant="lf-{n}-row-{active[n]}"
						onkeydown={(e) => onkeydown(e, n)}
						{@attach listFade(l.options)}
						{@attach watchFades(n)}
						{@attach pointerIntent({ onhover: (row) => (active[n] = Number(row.dataset.index)) })}
					>
						{#each MONTHS as month, i (month)}
							<div class="row h-8" id="lf-{n}-row-{i}" role="option" aria-selected={i === active[n]} data-index={i}>{month}</div>
						{/each}
					</div>
				</div>
				<div class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-label">
					<code>data-fade-top</code><span>{fades[n].top ? 'set' : 'not set'}</span>
					<code>data-fade-bottom</code><span>{fades[n].bottom ? 'set' : 'not set'}</span>
					<span class="text-muted-foreground">Selected</span><span>{MONTHS[active[n]]}</span>
				</div>
			</div>
		{/each}
	</div>
	<p class="m-0 text-label text-muted-foreground">Click a list and hold ↓. An end fades only while rows are clipped there, and the picked month stays a row clear of the fade. At December the bottom fade goes: that is the end. Without a fade, the picked month keeps the gap plus a row clear instead.</p>
</div>

<style>
	.frame {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
		overflow: hidden;
	}
	.list {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.row {
		display: flex;
		flex: none;
		align-items: center;
		margin-inline: var(--parasol-space-1);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		cursor: default;
		&[aria-selected='true'] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
</style>
