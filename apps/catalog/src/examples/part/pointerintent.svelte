<!--
  pointerIntent: one list, one active row. The readout shows the list's data-pointer-idle
  attribute as keys, real pointer moves and scrolling hand control back and forth.
-->
<script lang="ts">
	import { StatusBadge } from '@parasolui/ui/desktop'
	import { POINTER_IDLE_ATTR, pointerIntent } from '@parasolui/ui/pointer-intent'
	import type { Attachment } from 'svelte/attachments'

	const ITEMS = ['Rename', 'Duplicate', 'Move to…', 'Share', 'Export', 'Archive', 'Delete']
	let active = $state(0)
	/** The attribute as it is on the list: null when the pointer has control. */
	let idle = $state<string | null>('')
	let hovers = $state(0)

	const watchIdle: Attachment<HTMLElement> = (node) => {
		const read = () => (idle = node.getAttribute(POINTER_IDLE_ATTR))
		const observer = new MutationObserver(read)
		observer.observe(node, { attributes: true, attributeFilter: [POINTER_IDLE_ATTR] })
		read()
		return () => observer.disconnect()
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') active = (active + 1) % ITEMS.length
		else if (event.key === 'ArrowUp') active = (active - 1 + ITEMS.length) % ITEMS.length
		else if (event.key === 'Home') active = 0
		else if (event.key === 'End') active = ITEMS.length - 1
		else return
		event.preventDefault()
		document.getElementById(`pi-row-${active}`)?.scrollIntoView({ block: 'nearest' })
	}
</script>

<div class="flex flex-col gap-3">
	<div class="grid max-w-md items-start gap-3 sm:grid-cols-2">
		<div
			class="list parasol-focus-inset max-h-36"
			role="listbox"
			tabindex="0"
			aria-label="Actions"
			aria-activedescendant="pi-row-{active}"
			{onkeydown}
			{@attach pointerIntent({
				onhover: (row) => {
					active = Number(row.dataset.index)
					hovers++
				},
			})}
			{@attach watchIdle}
		>
			{#each ITEMS as item, i (item)}
				<div class="row" id="pi-row-{i}" role="option" aria-selected={i === active} data-index={i}>{item}</div>
			{/each}
		</div>
		<div class="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-label">
			<code>data-pointer-idle</code>
			<span>
				{#if idle === null}<StatusBadge tone="neutral" label="not set" dot={false} />{:else}<StatusBadge tone="info" label={idle === '' ? 'set' : `"${idle}"`} dot={false} />{/if}
			</span>
			<span class="text-muted-foreground">In control</span>
			<span>{idle === null ? 'The pointer' : idle === 'scroll' ? 'Neither: the list scrolled' : 'The keyboard'}</span>
			<span class="text-muted-foreground">onhover calls</span>
			<span class="tabular-nums">{hovers}</span>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Move the pointer over the list: the attribute goes and the row under it is active. Now press a key, or scroll the list with the wheel and keep the mouse still: the attribute is back, and the row that slid under the pointer stays plain.</p>
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		background: var(--background);
	}
	.row {
		display: flex;
		flex: none;
		align-items: center;
		height: var(--parasol-row-h);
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
