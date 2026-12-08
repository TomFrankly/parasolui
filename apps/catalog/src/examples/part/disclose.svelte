<!--
  disclose: panes that open and close when a class flips (h-0 on and off). discloseAttach is the
  same for a pane inside an {#each}. The duration is the `slow` token, read where the pane is.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { disclose, discloseAttach } from '@parasolui/ui/motion/disclose.svelte'
	import { tokenMs } from '@parasolui/ui/motion/flip'
	import Code from '../../example/Code.svelte'

	const ms = () => tokenMs(document.documentElement, '--parasol-duration-slow')

	const QUESTIONS = [
		{ q: 'Can I change my plan later?', a: 'Yes. A change takes effect at the start of the next billing month.' },
		{ q: 'Do you keep my files if I leave?', a: 'For thirty days. After that they are deleted for good.' },
	]
	let openRows = $state<Record<string, boolean>>({})

	let notes = $state(false)
	let pane = $state<HTMLElement | null>(null)
	disclose(
		() => pane,
		() => notes,
		ms,
	)
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-sm flex-col rounded-md bg-background p-1 text-body">
		{#each QUESTIONS as item (item.q)}
			{@const open = !!openRows[item.q]}
			<Button variant="ghost" size="sm" class="justify-between" aria-expanded={open} onclick={() => (openRows[item.q] = !open)}>
				{item.q}
				<ParasolIcon name={open ? 'lucide:chevron-down' : 'lucide:chevron-right'} class="size-4" />
			</Button>
			<div class={['overflow-hidden', !open && 'h-0']} inert={!open} {@attach discloseAttach(() => open, ms)}>
				<p class="m-0 px-2.5 pb-2 text-label text-muted-foreground">{item.a}</p>
			</div>
		{/each}
		<Button variant="ghost" size="sm" class="justify-between" aria-expanded={notes} onclick={() => (notes = !notes)}>
			Release notes
			<ParasolIcon name={notes ? 'lucide:chevron-down' : 'lucide:chevron-right'} class="size-4" />
		</Button>
		<div bind:this={pane} class={['overflow-hidden', !notes && 'h-0']} inert={!notes}>
			<p class="m-0 px-2.5 pb-2 text-label text-muted-foreground">Faster search, and the sidebar remembers its width.</p>
		</div>
	</div>
	<p class="m-0 text-label text-muted-foreground">Open and close a row. The answer is clipped open or shut and the rows below slide. The first two use <code>discloseAttach</code> (they are in an each block), the last one <code>disclose</code>.</p>
	<Code
		code={`import { disclose, discloseAttach } from '@parasolui/ui/motion/disclose.svelte'

let pane = $state<HTMLElement | null>(null)
disclose(() => pane, () => open, () => 200)

<div bind:this={pane} class={['overflow-hidden', !open && 'h-0']}>…</div>

<!-- in an {#each} -->
<div class={['overflow-hidden', !open && 'h-0']} {@attach discloseAttach(() => open, () => 200)}>…</div>`}
	/>
</div>
