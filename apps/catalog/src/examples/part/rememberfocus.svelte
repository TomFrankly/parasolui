<!--
  The focus-return helpers. Top: a panel that gives focus back to whatever opened it
  (rememberFocus). Bottom: remove a chip and focus moves to the next one (focusAfterRemoval).
-->
<script module lang="ts">
	export const also = ['flourish:focus-return']
</script>

<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import ParasolIcon from '@parasolui/ui/icon.svelte'
	import { Input } from '@parasolui/ui/input'
	import { focusAfterRemoval, rememberFocus } from '@parasolui/ui/restore-focus'
	import { Switch } from '@parasolui/ui/switch'
	import { tick } from 'svelte'
	import Code from '../../example/Code.svelte'

	let giveBack = $state(true)
	let editing = $state<string | null>(null)
	let field = $state<HTMLElement | null>(null)
	let restore: ReturnType<typeof rememberFocus> | null = null

	function open(what: string) {
		// Before anything opens: the button that was pressed still has focus.
		restore = rememberFocus()
		editing = what
	}
	async function done() {
		editing = null
		await tick()
		if (giveBack) restore?.()
	}
	$effect(() => field?.focus())

	const ALL = ['Design', 'Billing', 'Urgent', 'Later']
	let labels = $state([...ALL])
	let chips = $state<HTMLElement | null>(null)
	let reset = $state<HTMLElement | null>(null)
	async function remove(index: number) {
		labels.splice(index, 1)
		await tick()
		focusAfterRemoval(() => chips?.querySelectorAll<HTMLElement>('[data-remove]') ?? [], index, reset)
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex max-w-md flex-col gap-2">
		<div class="flex flex-wrap items-center gap-2">
			<Button size="sm" variant="secondary" onclick={() => open('title')}>Edit the title</Button>
			<Button size="sm" variant="secondary" onclick={() => open('owner')}>Edit the owner</Button>
			<label class="flex items-center gap-2 text-label"><Switch bind:checked={giveBack} aria-label="Give focus back" />Give focus back</label>
		</div>
		{#if editing}
			<div class="flex items-center gap-2 rounded-md bg-background p-2">
				<Input bind:ref={field} aria-label="The {editing}" placeholder="The {editing}" onkeydown={(event) => (event.key === 'Enter' || event.key === 'Escape') && done()} />
				<Button size="sm" onclick={done}>Done</Button>
			</div>
		{/if}
	</div>
	<div bind:this={chips} class="flex max-w-md flex-wrap items-center gap-1.5">
		{#each labels as label, i (label)}
			<span class="flex items-center gap-0.5 rounded-md bg-background py-0.5 ps-2 pe-0.5 text-label">
				{label}
				<Button data-remove size="icon-xs" variant="ghost" aria-label="Remove {label}" onclick={() => remove(i)}><ParasolIcon name="lucide:x" class="size-3.5" /></Button>
			</span>
		{/each}
		<Button bind:ref={reset} size="xs" variant="ghost" onclick={() => (labels = [...ALL])}>Put them back</Button>
	</div>
	<p class="m-0 text-label text-muted-foreground">Use the keyboard. Tab to an Edit button, press Enter, then Enter again in the field: focus is back on the button you came from. With the switch off it is lost and Tab starts from the top of the page. Then Tab to a chip’s ✕ and press Enter: focus lands on the next chip, and on “Put them back” when none are left.</p>
	<Code
		code={`import { focusAfterRemoval, rememberFocus, restoreFocusOnClose } from '@parasolui/ui/restore-focus'

const restore = rememberFocus() // before opening
restore({ fallback: headerButton }) // after closing

// Or on the overlay's root: it remembers when it mounts and gives back when it goes.
<div {@attach restoreFocusOnClose()}>…</div>

await tick()
focusAfterRemoval(removeButtons, index, addField)`}
	/>
</div>
