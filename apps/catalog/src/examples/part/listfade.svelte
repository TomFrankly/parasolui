<!--
  listFade and revealRow on a plain list: the clipped ends fade, and the arrow keys keep the
  next row peeking under the fade.
-->
<script lang="ts">
	import { listFade, revealRow } from '@parasolui/ui/list-fade'
	import { pointerIntent } from '@parasolui/ui/pointer-intent'
	import { tick } from 'svelte'
	import type { Attachment } from 'svelte/attachments'

	const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
	let active = $state(0)
	let list = $state<HTMLElement | null>(null)
	let fades = $state({ top: false, bottom: false })

	/** Reads the data-fade-top / data-fade-bottom attributes listFade keeps on the scroller. */
	const watchFades: Attachment<HTMLElement> = (node) => {
		const read = () => (fades = { top: node.hasAttribute('data-fade-top'), bottom: node.hasAttribute('data-fade-bottom') })
		const observer = new MutationObserver(read)
		observer.observe(node, { attributes: true, attributeFilter: ['data-fade-top', 'data-fade-bottom'] })
		read()
		return () => observer.disconnect()
	}

	async function onkeydown(event: KeyboardEvent) {
		const to = { ArrowDown: active + 1, ArrowUp: active - 1, Home: 0, End: MONTHS.length - 1 }[event.key]
		if (to === undefined) return
		event.preventDefault()
		active = Math.max(0, Math.min(MONTHS.length - 1, to))
		await tick()
		revealRow(list, list?.querySelector('[aria-selected="true"]'))
	}
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-md items-start gap-3 sm:grid-cols-2">
		<div
			bind:this={list}
			class="list parasol-focus-inset h-40"
			role="listbox"
			tabindex="0"
			aria-label="Months"
			aria-activedescendant="lf-row-{active}"
			{onkeydown}
			{@attach listFade()}
			{@attach watchFades}
			{@attach pointerIntent({ onhover: (row) => (active = Number(row.dataset.index)) })}
		>
			{#each MONTHS as month, i (month)}
				<div class="row h-8" id="lf-row-{i}" role="option" aria-selected={i === active} data-index={i}>{month}</div>
			{/each}
		</div>
		<div class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-label">
			<code>data-fade-top</code><span>{fades.top ? 'set' : 'not set'}</span>
			<code>data-fade-bottom</code><span>{fades.bottom ? 'set' : 'not set'}</span>
			<span class="text-muted-foreground">Selected</span><span>{MONTHS[active]}</span>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Click the list and hold ↓. An end fades only while rows are clipped there, and the next month always peeks under the fade. At December the bottom fade goes: that is the end.</p>
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overscroll-behavior: contain;
		border-radius: var(--parasol-radius-8);
		background: var(--background);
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
