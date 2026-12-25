<!-- A dialog in the app's own layer, opened from another that covers the page: the first one makes the app inert. -->
<script lang="ts">
	import * as Dialog from '.'

	let { portal = {}, inside = false }: { portal?: { disabled?: boolean }; inside?: boolean } = $props()
	let first = $state(false)
	let second = $state(false)
	let layer = $state<HTMLElement | null>(null)
	let frame = $state<HTMLElement | null>(null)
</script>

<button data-testid="open" onclick={() => (first = true)}>Open</button>
<main data-testid="app">
	<p data-testid="words">Words</p>
	<div bind:this={frame} style="position: relative"></div>
	<div>
		<Dialog.Root bind:open={second}>
			<Dialog.Content look="surface" data-testid="second" portalProps={{ to: layer ?? undefined, ...portal }} container={inside ? frame : null}><Dialog.Title>Second</Dialog.Title><button data-testid="field">Field</button></Dialog.Content>
		</Dialog.Root>
	</div>
	<div bind:this={layer}></div>
</main>
<Dialog.Root bind:open={first}>
	<Dialog.Content look="surface" data-testid="first" portalProps={{ to: 'body' }}><Dialog.Title>First</Dialog.Title><button data-testid="next" onclick={() => (second = true)}>Next</button></Dialog.Content>
</Dialog.Root>
